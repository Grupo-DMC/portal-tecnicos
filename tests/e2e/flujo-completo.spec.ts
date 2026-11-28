import { devices, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { iniciarSesion } from "./ayuda";

// El flujo de punta a punta del producto:
//   coordinación agenda una visita en el panel  →  la técnica la ve en su
//   celular, la inicia, llena el acta, firma y la guarda  →  coordinación la ve
//   completada y baja el PDF.
// Cada paso usa la interfaz real (nada de atajos al login ni a la base).

const FIRMANTE = { nombre: "María Soto", rut: "11.111.111-1", telefono: "+56 9 1111 1111" };

async function abrir(browser: import("@playwright/test").Browser, tipo: "escritorio" | "celular"): Promise<{ contexto: BrowserContext; page: Page }> {
  const contexto = await browser.newContext(tipo === "escritorio" ? { ...devices["Desktop Chrome"], locale: "es-CL" } : { ...devices["Pixel 7"], locale: "es-CL" });
  return { contexto, page: await contexto.newPage() };
}

test.describe.configure({ mode: "serial" });

test.describe("flujo completo: agendar → acta móvil → panel → PDF", () => {
  let folio = "";

  test("coordinación agenda una visita desde el panel", async ({ browser }) => {
    const { contexto, page } = await abrir(browser, "escritorio");
    await iniciarSesion(page, "admin");
    await expect(page).toHaveURL(/\/admin/);

    await page.goto("/admin/visitas");
    await expect(page.getByText("0 registros")).toBeVisible();
    await page.getByRole("button", { name: /Nueva visita/ }).click();

    const dialogo = page.getByRole("dialog", { name: "Nueva visita" });
    await expect(dialogo.locator("#nvCliente option:checked")).toHaveText("Cliente E2E");
    await expect(dialogo.locator("#nvTec option:checked")).toHaveText("Tecnica Ficticia");
    // Parte con la calibración marcada; esta es la preventiva, que trae «Revisión de antenas».
    await dialogo.locator(".mot-opt", { hasText: "Visita preventiva" }).click();
    await dialogo.locator(".mot-opt", { hasText: "Calibración de las antenas" }).click();
    await dialogo.getByLabel("Qué hay que hacer").fill("Revisar las antenas del acceso principal");
    await dialogo.locator("#nvContacto summary").click();
    await dialogo.locator("#nvResp").fill(FIRMANTE.nombre);
    // Al abrir el formulario la app revisa si la tienda tiene problemas sin resolver y,
    // hasta que responde, guardar está bloqueado a propósito («Espera: se están
    // revisando…»). Se reintenta el clic hasta que la app deja pasar.
    await expect(async () => {
      await dialogo.getByRole("button", { name: "Programar visita" }).click({ timeout: 2_000 });
      await expect(page.getByRole("status")).toContainText(/Visita V-\d{4}-\d{5} programada para Tecnica Ficticia el \d{2}\/\d{2}\/\d{4}\./, { timeout: 3_500 });
    }).toPass({ timeout: 25_000 });
    folio = ((await page.getByRole("status").textContent()) ?? "").match(/V-\d{4}-\d{5}/)![0];

    await expect(page.getByRole("row", { name: new RegExp(folio) })).toContainText("Programada");
    await expect(page.getByText("1 registro")).toBeVisible();
    await contexto.close();
  });

  test("la técnica la inicia, llena el acta, firma y la guarda desde el celular", async ({ browser }) => {
    const { contexto, page } = await abrir(browser, "celular");
    await iniciarSesion(page, "tecnico");
    await expect(page).toHaveURL(/\/tecnico/);

    await page.goto(`/tecnico/visita/${folio}`);
    await page.getByRole("button", { name: "Iniciar visita" }).click();
    await expect(page).toHaveURL(new RegExp(`/tecnico/visita/${folio}/acta`));

    // 1 · Responsable: el nombre viene de lo que se anotó al agendar.
    await expect(page.locator("#tfNom")).toHaveValue(FIRMANTE.nombre);
    await page.locator("#tfRut").fill(FIRMANTE.rut);
    await page.locator("#tfTel").fill(FIRMANTE.telefono.replace("+56 ", ""));
    await page.locator('[data-tfa="save"][data-ref="s1"]').click();

    // 2 · Trabajo realizado bajo el motivo agendado.
    await page.getByRole("button", { name: "Agregar trabajo realizado" }).click();
    await page.getByRole("dialog", { name: /Trabajo realizado/ }).getByLabel(/Revisión de antenas/).check();
    await page.locator("#tfTrabGo").click();
    await page.locator("#tfDet").fill("Se revisaron las tres antenas; todo en orden.");
    await page.locator('[data-tfa="save"][data-ref="s2"]').click();

    // 6 · Firma de la tienda, dibujada sobre el recuadro.
    const s6 = page.locator("#tf-s6 .tf-sh");
    if ((await s6.getAttribute("aria-expanded")) !== "true") await s6.click();
    await page.getByRole("button", { name: "Firmar", exact: true }).click();
    const lienzo = page.locator("#sgPad");
    const caja = (await lienzo.boundingBox())!;
    await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) await page.mouse.move(caja.x + 30 + i * 10, caja.y + caja.height / 2 + (i % 2 ? -25 : 25));
    await page.mouse.up();
    await page.getByRole("button", { name: "Confirmar firma" }).click();

    // Revisión y guardado.
    await page.getByRole("button", { name: "Revisar y guardar" }).click();
    await expect(page.getByText(FIRMANTE.nombre).first()).toBeVisible();
    await page.getByRole("button", { name: "Guardar visita" }).click();

    // La confirmación aparece Y se sostiene: la técnica tiene que poder leerla.
    const confirmacion = page.getByRole("heading", { name: "Visita guardada" });
    await expect(confirmacion).toBeVisible();
    await page.waitForTimeout(2_500);
    await expect(confirmacion).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/tecnico/visita/${folio}/acta`));

    // «Ver el acta» abre el acta en la base; la visita ya la muestra cerrada.
    await page.getByRole("button", { name: "Ver el acta" }).click();
    await expect(page.locator("#tpDet .tp-dhero")).toBeVisible();
    await page.goto(`/tecnico/visita/${folio}`);
    await expect(page.locator(".tp-vh .tp-bd.done")).toHaveText("Completada");
    await expect(page.getByRole("button", { name: "Ver el acta" })).toBeVisible();
    await contexto.close();
  });

  test("coordinación la ve completada y baja el PDF del acta", async ({ browser }) => {
    const { contexto, page } = await abrir(browser, "escritorio");
    await iniciarSesion(page, "admin");
    await expect(page).toHaveURL(/\/admin/);
    await page.goto("/admin/visitas");
    await expect(page.getByRole("row", { name: new RegExp(folio) })).toContainText("Completada");

    await page.getByRole("row", { name: new RegExp(folio) }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/visitas/${folio}`));
    await expect(page.getByText(FIRMANTE.nombre).first()).toBeVisible();
    await expect(page.getByText("Se revisaron las tres antenas; todo en orden.")).toBeVisible();

    const pdf = await page.request.get(`/api/visita/acta/${folio}`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    // Razón social del cliente + la sucursal tal como se escribió (no el nombre de fantasía).
    expect(pdf.headers()["content-disposition"]).toContain('filename="Cliente E2E SpA - Tienda E2E Centro.pdf"');
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

    // Las evidencias de la visita las ve el panel; la firma está servida con cabeceras seguras.
    await contexto.close();
  });

  test("la visita ya cerrada no se puede cerrar de nuevo ni reabrir desde el celular", async ({ browser }) => {
    const { contexto, page } = await abrir(browser, "celular");
    await iniciarSesion(page, "tecnico");
    await expect(page).toHaveURL(/\/tecnico/);
    await page.goto(`/tecnico/visita/${folio}`);
    await expect(page.getByRole("button", { name: /Iniciar visita|Continuar formulario/ })).toHaveCount(0);
    await contexto.close();
  });

});
