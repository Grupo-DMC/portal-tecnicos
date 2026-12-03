import { expect, test, type Browser, type Page } from "@playwright/test";
import sql from "mssql";
import { BASE_E2E, CLAVE_E2E, CUENTAS, configBd } from "./base";
import { T } from "@/lib/db/esquema";

// El panel de técnico rehecho desde panel-operacion.html (#tp y el formulario del acta),
// de punta a punta y en dos anchos (390 y 1440 px): iniciar (y que no deje una segunda
// en curso), las 6 secciones con sus errores, foto PNG y video webm de 2 s, firma, la
// revisión con el RUT enmascarado, la pantalla final, el borrador que se recupera al
// recargar, reagendar con el selector de fecha, agregar una visita en terreno, corregir
// el acta (pide el motivo) y que coordinación vea cada cambio en la campanita.

const RUT = "11.111.111-1";
const RUT_OCULTO = "11.111.***-1";

async function conBase<T2>(fn: (pool: sql.ConnectionPool) => Promise<T2>): Promise<T2> {
  const cfg = configBd()!;
  const pool = await new sql.ConnectionPool({ ...cfg, database: BASE_E2E, options: { encrypt: true, trustServerCertificate: true } }).connect();
  try {
    return await fn(pool);
  } finally {
    await pool.close();
  }
}

/**
 * Un trabajo que exige detalle (con cantidad), un problema abierto en una visita
 * anterior de la tienda y dos visitas de hoy para la técnica: la primera viene a
 * resolver ese problema. Devuelve sus folios.
 */
async function sembrar(marca: string) {
  return conBase(async (pool) => {
    await pool.request().batch(`
      IF NOT EXISTS (SELECT 1 FROM ${T.catalogo_trabajo} WHERE codigo = 'CAMBIO_ACCESORIOS')
      BEGIN
        INSERT INTO ${T.catalogo_trabajo} (codigo, nombre, grupo_label, orden) VALUES ('CAMBIO_ACCESORIOS', N'Cambio de accesorios', N'Accesorios', 2);
        INSERT INTO ${T.catalogo_trabajo_subtrabajo} (trabajo_id, etiqueta, orden, permite_cantidad)
          SELECT id, N'Fuente de poder AM', 1, 1 FROM ${T.catalogo_trabajo} WHERE codigo = 'CAMBIO_ACCESORIOS';
        INSERT INTO ${T.catalogo_motivo_trabajo} (motivo_id, trabajo_id, orden)
          SELECT m.id, t.id, 2 FROM ${T.catalogo_motivo} m CROSS JOIN ${T.catalogo_trabajo} t WHERE m.codigo = 'VISITA' AND t.codigo = 'CAMBIO_ACCESORIOS';
      END`);
    const r = await pool.request().input("marca", sql.NVarChar(40), marca).query<{ v1: string; v2: string }>(`
      DECLARE @tec bigint = (SELECT id FROM ${T.tecnico} WHERE email = '${CUENTAS.tecnico.email}');
      DECLARE @suc bigint = (SELECT TOP 1 id FROM ${T.sucursal} ORDER BY id), @cli bigint = (SELECT TOP 1 cliente_id FROM ${T.sucursal} ORDER BY id);
      DECLARE @vieja bigint, @p bigint, @v1 bigint, @v2 bigint;
      INSERT INTO ${T.visita} (cliente_id, sucursal_id, tecnico_id, motivo_codigo, estado, fecha_programada, trabajo_solicitado)
        VALUES (@cli, @suc, @tec, 'VISITA', 'COMPLETADA', DATEADD(day, -20, CAST(SYSDATETIME() AS date)), N'Anterior ' + @marca);
      SET @vieja = SCOPE_IDENTITY();
      INSERT INTO ${T.problema} (visita_id, tipo_codigo, estado, descripcion) VALUES (@vieja, 'OTRO', 'ABIERTO', N'La antena 2 suena sola ' + @marca);
      SET @p = SCOPE_IDENTITY();
      INSERT INTO ${T.visita} (cliente_id, sucursal_id, tecnico_id, motivo_codigo, estado, fecha_programada, hora_programada, trabajo_solicitado, responsable_nombre)
        VALUES (@cli, @suc, @tec, 'VISITA', 'PROGRAMADA', CAST(SYSDATETIME() AS date), '09:00', N'Revisar las antenas ' + @marca, N'María Soto');
      SET @v1 = SCOPE_IDENTITY();
      INSERT INTO ${T.visita_motivo} (visita_id, motivo_codigo, orden) VALUES (@v1, 'VISITA', 0);
      INSERT INTO ${T.problema_visita_resolucion} (problema_id, visita_id) VALUES (@p, @v1);
      INSERT INTO ${T.visita} (cliente_id, sucursal_id, tecnico_id, motivo_codigo, estado, fecha_programada, hora_programada, trabajo_solicitado)
        VALUES (@cli, @suc, @tec, 'VISITA', 'PROGRAMADA', CAST(SYSDATETIME() AS date), '15:00', N'Segunda ' + @marca);
      SET @v2 = SCOPE_IDENTITY();
      INSERT INTO ${T.visita_motivo} (visita_id, motivo_codigo, orden) VALUES (@v2, 'VISITA', 0);
      SELECT (SELECT folio FROM ${T.visita} WHERE id = @v1) AS v1, (SELECT folio FROM ${T.visita} WHERE id = @v2) AS v2;`);
    return r.recordset[0];
  });
}

/** Una foto PNG y un video webm de 2 s, hechos en el navegador. */
async function medios(browser: Browser) {
  const p = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await p.setContent(`<body style="margin:0"><div style="width:400px;height:300px;background:linear-gradient(135deg,#6A1F7E,#E2A13B)"></div></body>`);
  const png = await p.screenshot({ type: "png" });
  const b64 = await p.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 240;
    const x = c.getContext("2d")!;
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: "video/webm" });
    const partes: Blob[] = [];
    rec.ondataavailable = (e) => partes.push(e.data);
    let t = 0;
    const iv = setInterval(() => {
      x.fillStyle = `hsl(${(t += 12) % 360} 60% 50%)`;
      x.fillRect(0, 0, 320, 240);
    }, 60);
    rec.start();
    await new Promise((r) => setTimeout(r, 2000));
    rec.stop();
    clearInterval(iv);
    await new Promise((r) => (rec.onstop = r));
    const buf = new Uint8Array(await new Blob(partes, { type: "video/webm" }).arrayBuffer());
    let s = "";
    buf.forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s);
  });
  await p.close();
  return { png, webm: Buffer.from(b64, "base64") };
}

async function entrar(page: Page, cuenta: keyof typeof CUENTAS) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(CUENTAS[cuenta].email);
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE_E2E);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page).toHaveURL(cuenta === "tecnico" ? /\/tecnico/ : /\/admin/);
}

const aviso = (page: Page) => page.locator(".tp .toast");
const estado = (page: Page, k: string) => page.locator(`#tf-${k} .tf-st`);

for (const ancho of [390, 1440]) {
  test.describe(`panel de técnico a ${ancho} px`, () => {
    test.describe.configure({ mode: "serial" });
    test.use({ viewport: { width: ancho, height: ancho > 600 ? 900 : 844 }, hasTouch: ancho < 600 });
    let v1 = "", v2 = "", agregada = "";

    test.beforeAll(async () => {
      ({ v1, v2 } = await sembrar(`${ancho}`));
    });

    test("el flujo del acta, de iniciar a la pantalla final", async ({ page, browser }) => {
      test.setTimeout(180_000);
      const { png, webm } = await medios(browser);
      const consola: string[] = [];
      // Con la URL: el texto de un 404 de Chrome no la trae, y sin ella el filtro de
      // abajo no reconoce los `/_vercel/*` de Analytics, que fuera de Vercel no existen.
      page.on("console", (m) => (m.type() === "warning" || m.type() === "error") && consola.push(`${m.text()} ${m.location().url}`));
      await entrar(page, "tecnico");

      // Iniciar una visita de hoy abre el formulario.
      await page.goto(`/tecnico/visita/${v1}`);
      await page.getByRole("button", { name: "Iniciar visita" }).click();
      await expect(page).toHaveURL(new RegExp(`/tecnico/visita/${v1}/acta$`));
      // …y no deja una segunda en curso.
      await page.goto(`/tecnico/visita/${v2}`);
      await page.getByRole("button", { name: "Iniciar visita" }).click();
      await expect(aviso(page)).toHaveText(`Ya tienes en curso ${v1}. Termínala o reagéndala antes de iniciar otra.`);
      await page.goto(`/tecnico/visita/${v1}/acta`);

      // 1 · Teléfono de 8 dígitos: error; «2 2345 6789»: vale.
      await expect(page.locator("#tfNom")).toHaveValue("María Soto");
      await page.locator("#tfRut").fill(RUT);
      await page.locator("#tfTel").fill("1234 5678");
      await page.locator('[data-tfa="save"][data-ref="s1"]').click();
      await expect(page.getByText("Escribe los 9 dígitos que van después de +56.")).toBeVisible();
      await page.locator("#tfTel").fill("2 2345 6789");
      await page.locator('[data-tfa="save"][data-ref="s1"]').click();
      await expect(estado(page, "s1")).toHaveText("Guardada");

      // 2 · Un trabajo que exige detalle: error y luego «+ 1».
      await page.getByRole("button", { name: "Agregar trabajo realizado" }).click();
      const trab = page.getByRole("dialog", { name: /Trabajo realizado/ });
      await trab.getByLabel(/Cambio de accesorios/).check();
      await trab.locator("#tfTrabGo").click();
      await expect(trab.locator("#tfTrabErr")).toHaveText("Detalla «Cambio de accesorios»: marca o cuenta al menos una opción.");
      await trab.getByRole("button", { name: "Más" }).click();
      await expect(trab.locator(".tf-qty output")).toHaveText("1");
      await trab.locator("#tfTrabGo").click();
      await expect(trab).toBeHidden();
      await page.locator('[data-tfa="save"][data-ref="s2"]').click();
      await expect(estado(page, "s2")).toHaveText("1 trabajo");

      // 3 · «Lo resolví» el problema que venía a resolver.
      await expect(estado(page, "s3")).toHaveText("Responde 1");
      await page.getByRole("button", { name: "Lo resolví" }).click();
      await page.getByRole("button", { name: "Sin problemas · seguir" }).click();
      await expect(estado(page, "s3")).toHaveText("Sin problemas");
      await page.getByRole("button", { name: "Sin comentario · seguir" }).click();

      // El borrador se recupera al recargar a mitad del formulario.
      await page.reload();
      await expect(aviso(page)).toContainText("Recuperamos lo que llevabas en este celular.");
      await expect(estado(page, "s1")).toHaveText("Guardada");
      await expect(estado(page, "s2")).toHaveText("1 trabajo");
      await expect(estado(page, "s3")).toHaveText("Sin problemas");

      // 5 · Una foto PNG y un video webm de 2 s.
      const s5 = page.locator("#tf-s5 .tf-sh");
      if ((await s5.getAttribute("aria-expanded")) !== "true") await s5.click();
      await page.locator('input[data-tfm="wf-gal"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
      await expect(page.locator("#tf-s5 .tf-thumb")).toHaveCount(1);
      await page.locator('input[data-tfm="wv"]').setInputFiles({ name: "video.webm", mimeType: "video/webm", buffer: webm });
      await expect(page.locator("#tf-s5 .tf-vid")).toHaveCount(1);
      await expect(page.locator("#tf-s5 .tf-vid span")).not.toContainText("%", { timeout: 30_000 });
      await page.getByRole("button", { name: "Guardar 1 foto y 1 video" }).click();
      await expect(estado(page, "s5")).toHaveText("1 foto · 1 video");

      // 6 · Firma en el recuadro.
      const s6 = page.locator("#tf-s6 .tf-sh");
      if ((await s6.getAttribute("aria-expanded")) !== "true") await s6.click();
      await page.getByRole("button", { name: "Firmar", exact: true }).click();
      const firma = page.getByRole("dialog", { name: "Firma de la tienda" });
      await expect(firma.locator("#sgNom")).toHaveValue("María Soto");
      const c = (await firma.locator("#sgPad").boundingBox())!;
      await page.mouse.move(c.x + 30, c.y + c.height / 2);
      await page.mouse.down();
      for (let i = 0; i < 30; i++) await page.mouse.move(c.x + 30 + i * 8, c.y + c.height / 2 + Math.sin(i / 2) * 30);
      await page.mouse.up();
      await firma.getByRole("button", { name: "Confirmar firma" }).click();
      await expect(estado(page, "s6")).toHaveText("Firmada");

      // Revisión: el RUT de quien recibe va enmascarado.
      await page.getByRole("button", { name: "Revisar y guardar" }).click();
      const rv = page.locator(".tf-rv").first();
      await expect(rv).toContainText(`RUT ${RUT_OCULTO}`);
      await expect(rv).not.toContainText(RUT);
      await expect(rv).toContainText("Quedó resuelto: 1 problema anterior.");

      // Guardar y la pantalla final con exactamente 3 botones.
      await page.getByRole("button", { name: "Guardar visita" }).click();
      await expect(page.getByRole("heading", { name: "Visita guardada" })).toBeVisible({ timeout: 20_000 });
      await expect(page.locator(".tf-links > *")).toHaveCount(3);
      await expect(page.locator(".tf-links")).toContainText("Siguiente visita, 15:00");
      expect(await page.evaluate((f) => localStorage.getItem(`dmc-acta-${f}`), v1)).toBeNull();
      expect(consola.filter((m) => !/Vercel|_vercel|Refused to execute script/i.test(m))).toEqual([]);
    });

    test("reagendar con el selector de fecha", async ({ page }) => {
      await entrar(page, "tecnico");
      await page.goto(`/tecnico/visita/${v2}`);
      await page.getByText("Otras acciones de la visita").click();
      await page.getByRole("button", { name: "Reagendar visita" }).click();
      const hoja = page.getByRole("dialog", { name: "Reagendar visita" });
      await hoja.getByRole("button", { name: "Reagendar" }).click();
      await expect(hoja.getByText("Elige la nueva fecha.")).toBeVisible();
      await hoja.locator("#trFecha").click();
      // El calendario va en una capa flotante sobre `body` (Flotante), no dentro de la hoja.
      const dp = page.getByRole("dialog", { name: "Elegir fecha" });
      // Los días anteriores a hoy, deshabilitados.
      const ayer = new Date(Date.now() - 864e5);
      if (ayer.getMonth() === new Date().getMonth()) {
        await expect(dp.locator(`[data-dpd$="-${String(ayer.getDate()).padStart(2, "0")}"]`).first()).toBeDisabled();
      }
      await dp.getByRole("button", { name: "Mañana", exact: true }).click();
      await expect(dp.locator(".dp-d.sel")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      const pasado = new Date(Date.now() + 2 * 864e5);
      await expect(dp.locator(".dp-d.sel")).toHaveText(String(pasado.getDate()));
      // Esc cierra solo el selector, no el panel.
      await page.keyboard.press("Escape");
      await expect(dp).toBeHidden();
      await expect(hoja).toBeVisible();
      await hoja.locator("#trFecha").click();
      await dp.getByRole("button", { name: "Pasado mañana" }).click();
      await dp.getByRole("button", { name: "Aplicar" }).click();
      await expect(hoja.locator("#trFecha")).not.toHaveClass(/empty/);
      await hoja.getByRole("button", { name: "Reagendar" }).click();
      await expect(aviso(page)).toContainText(`Reagendaste ${v2} para el`);
    });

    test("agregar una visita en terreno", async ({ page }) => {
      await entrar(page, "tecnico");
      await page.goto("/tecnico/visitas");
      await page.getByRole("button", { name: "Agregar visita" }).click();
      const hoja = page.getByRole("dialog", { name: "Agregar visita" });
      // Cliente es un selector buscable: se escribe para filtrar y se toca la opción.
      await hoja.locator("#taCli").fill("Cliente E2E");
      await page.getByRole("option", { name: "Cliente E2E" }).click();
      await hoja.locator(".mot-opt", { hasText: "Visita preventiva" }).click();
      await hoja.getByRole("button", { name: "Agregar visita" }).click();
      await expect(page).toHaveURL(/\/tecnico\/visita\/V-\d{4}-\d{5}$/);
      agregada = page.url().match(/V-\d{4}-\d{5}/)![0];
      await expect(page.getByText(/desde terreno/)).toBeAttached();
    });

    test("corregir el acta dentro del plazo pide el motivo", async ({ page }) => {
      await entrar(page, "tecnico");
      await page.goto(`/tecnico/visita/${v1}`);
      await page.getByRole("link", { name: "Corregir el acta" }).click();
      await expect(page.getByText("Corrigiendo un acta cerrada.")).toBeVisible();
      const s2 = page.locator("#tf-s2 .tf-sh");
      await s2.click();
      await page.locator("#tfDet").fill("Se cambió la fuente de poder de la antena 2.");
      await page.locator('[data-tfa="save"][data-ref="s2"]').click();
      await page.getByRole("button", { name: "Revisar los cambios" }).click();
      await page.getByRole("button", { name: "Guardar corrección" }).click();
      await expect(page.getByText("Cuenta por qué corriges el acta.")).toBeVisible();
      await page.locator("#tfWhy").fill("Me faltó anotar el detalle del trabajo.");
      await page.getByRole("button", { name: "Guardar corrección" }).click();
      await expect(page.getByRole("heading", { name: "Acta corregida" })).toBeVisible({ timeout: 20_000 });
    });

    test("coordinación ve cada cambio en la campanita", async ({ page }) => {
      await entrar(page, "admin");
      await page.locator('button[aria-label^="Notificaciones"]:visible').click();
      const hoja = page.locator(".sheet.ntf");
      for (const t of [
        `inició la visita ${v1}`,
        `completó la visita ${v1} y cerró el acta`,
        `reagendó la visita ${v2}`,
        `agregó en terreno la visita ${agregada}`,
        `corrigió el acta de la visita ${v1}`,
      ])
        await expect(hoja.getByText(t, { exact: false }).first()).toBeVisible();
    });
  });
}
