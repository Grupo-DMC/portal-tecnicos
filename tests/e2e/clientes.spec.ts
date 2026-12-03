import { expect, test, type Page } from "@playwright/test";
import sql from "mssql";
import { BASE_E2E, configBd } from "./base";
import { elegir, entrarComo } from "./ayuda";
import { T } from "@/lib/db/esquema";

// Clientes (panel-operacion.html › section[data-view="clientes"] y [data-view="cliente"]):
// indicadores y pestañas, búsqueda, orden y páginas de la lista, y la ficha con su
// historial, tiendas, marcas, contactos y formularios. Los datos son propios
// (prefijo «E2E Lista» y «Volumen E2E») y se borran al final.

const VOL = { rut: "77.123.456-0", fant: "Volumen E2E", razon: "Volumen E2E Limitada" };
const N_LISTA = 26;

/** Dígito verificador (módulo 11). */
function dv(cuerpo: number): string {
  let s = 0;
  let m = 2;
  for (const c of String(cuerpo).split("").reverse()) {
    s += Number(c) * m;
    m = m === 7 ? 2 : m + 1;
  }
  const r = 11 - (s % 11);
  return r === 11 ? "0" : r === 10 ? "K" : String(r);
}
const rut = (cuerpo: number) => `${cuerpo.toLocaleString("de-DE")}-${dv(cuerpo)}`;
VOL.rut = rut(77123456);

async function enBase<R = unknown>(texto: string): Promise<R[]> {
  const pool = await new sql.ConnectionPool({ ...configBd()!, database: BASE_E2E, options: { encrypt: true, trustServerCertificate: true } }).connect();
  try {
    return ((await pool.request().batch(texto)).recordset ?? []) as R[];
  } finally {
    await pool.close();
  }
}

let idVol = 0;

test.beforeAll(async () => {
  const lista = Array.from({ length: N_LISTA }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return `('${rut(60000000 + i)}', N'E2E Lista ${n} SpA', N'E2E Lista ${n}', ${i === 0 ? 1 : "NULL"}, ${i === 1 ? 0 : 1}, ${i === 1 ? "N'Dejó de ser cliente'" : "NULL"})`;
  });
  const tiendas = Array.from({ length: 12 }, (_, i) => `(N'Tienda V${String(i + 1).padStart(2, "0")}', ${i})`).join(", ");
  await enBase(`
    IF NOT EXISTS (SELECT 1 FROM ${T.cliente} WHERE nombre_fantasia = N'${VOL.fant}')
    BEGIN
      INSERT INTO ${T.cliente} (rut, razon_social, nombre_fantasia, plan_calibracion, activo, motivo_inactivo) VALUES ${lista.join(", ")};
      INSERT INTO ${T.cliente} (rut, razon_social, nombre_fantasia, plan_calibracion, garantia_meses) VALUES ('${VOL.rut}', N'${VOL.razon}', N'${VOL.fant}', 1, 12);
      DECLARE @c bigint = (SELECT id FROM ${T.cliente} WHERE nombre_fantasia = N'${VOL.fant}');
      INSERT INTO ${T.marca} (cliente_id, nombre) VALUES (@c, N'${VOL.fant}');
      DECLARE @m bigint = (SELECT id FROM ${T.marca} WHERE cliente_id = @c);
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, nombre, direccion, comuna, region)
        SELECT @c, @m, t.nombre, N'Calle E2E ' + CAST(t.i AS nvarchar(4)), N'Providencia', N'Metropolitana' FROM (VALUES ${tiendas}) t(nombre, i);
      DECLARE @t bigint = (SELECT TOP 1 id FROM ${T.tecnico} ORDER BY id);
      -- 20 visitas: 16 completadas (la más nueva ayer), 2 programadas y 2 canceladas.
      INSERT INTO ${T.visita} (cliente_id, sucursal_id, tecnico_id, motivo_codigo, estado, fecha_programada, trabajo_solicitado)
        SELECT @c, s.id, @t, 'VISITA', v.estado, DATEADD(day, v.d, CAST(SYSDATETIME() AS date)), N'Revisión E2E'
          FROM (VALUES (1,'COMPLETADA',-1),(1,'COMPLETADA',-20),(1,'COMPLETADA',-40),(2,'COMPLETADA',-60),(2,'COMPLETADA',-80),
                       (2,'COMPLETADA',-100),(3,'COMPLETADA',-120),(3,'COMPLETADA',-140),(4,'COMPLETADA',-160),(4,'COMPLETADA',-180),
                       (5,'COMPLETADA',-200),(6,'COMPLETADA',-220),(7,'COMPLETADA',-240),(8,'COMPLETADA',-260),(9,'COMPLETADA',-280),
                       (10,'COMPLETADA',-300),(11,'PROGRAMADA',5),(12,'PROGRAMADA',9),(11,'CANCELADA',-30),(12,'CANCELADA',-50)) v(n, estado, d)
          JOIN (SELECT id, ROW_NUMBER() OVER (ORDER BY nombre) AS n FROM ${T.sucursal} WHERE cliente_id = @c) s ON s.n = v.n;
      INSERT INTO ${T.problema} (visita_id, tipo_codigo, estado, descripcion)
        SELECT TOP 1 id, 'ANTENA_NO_DETECTA', 'ABIERTO', N'No detecta E2E' FROM ${T.visita} WHERE cliente_id = @c AND estado = 'COMPLETADA' ORDER BY fecha_programada DESC;
    END;
  `);
  const [fila] = await enBase<{ id: number }>(`SELECT id FROM ${T.cliente} WHERE nombre_fantasia = N'${VOL.fant}'`);
  idVol = Number(fila.id);
});

test.afterAll(async () => {
  await enBase(`
    DECLARE @ids TABLE (id bigint);
    INSERT INTO @ids SELECT id FROM ${T.cliente} WHERE nombre_fantasia = N'${VOL.fant}' OR nombre_fantasia LIKE N'E2E Lista %';
    DECLARE @v TABLE (id bigint);
    INSERT INTO @v SELECT id FROM ${T.visita} WHERE cliente_id IN (SELECT id FROM @ids);
    DELETE FROM ${T.problema} WHERE visita_id IN (SELECT id FROM @v);
    DELETE FROM ${T.visita_estado_historial} WHERE visita_id IN (SELECT id FROM @v);
    DELETE FROM ${T.visita_motivo} WHERE visita_id IN (SELECT id FROM @v);
    DELETE FROM ${T.visita} WHERE id IN (SELECT id FROM @v);
    DECLARE @k TABLE (id bigint);
    INSERT INTO @k SELECT contacto_id FROM ${T.contacto_cargo}
      WHERE (alcance_tipo = 'CLIENTE' AND alcance_id IN (SELECT id FROM @ids))
         OR (alcance_tipo = 'MARCA' AND alcance_id IN (SELECT id FROM ${T.marca} WHERE cliente_id IN (SELECT id FROM @ids)));
    DELETE FROM ${T.contacto} WHERE id IN (SELECT id FROM @k) AND nombre LIKE N'%E2E%';
    DELETE FROM ${T.sucursal} WHERE cliente_id IN (SELECT id FROM @ids);
    DELETE FROM ${T.marca} WHERE cliente_id IN (SELECT id FROM @ids);
    DELETE FROM ${T.cliente} WHERE id IN (SELECT id FROM @ids);
  `).catch((e) => console.warn("No se pudo limpiar Clientes E2E:", e));
});

async function lista(page: Page) {
  await entrarComo(page, "admin");
  await page.goto("/admin/clientes");
  await expect(page.locator("#clTabs")).toBeVisible();
}
async function ficha(page: Page) {
  await entrarComo(page, "admin");
  await page.goto(`/admin/clientes/${idVol}`);
  await expect(page.locator("#cdTitle")).toHaveText(VOL.fant);
}
const tab = (page: Page, nombre: string) => page.locator("#clTabs [role=tab]", { hasText: new RegExp(`^${nombre}\\s*\\d`) });
const filas = (page: Page) => page.locator("#clRows tr");

test.describe("Clientes · lista", () => {
  test("los indicadores filtran y activan su pestaña; cada pestaña filtra", async ({ page }) => {
    await lista(page);
    const kpi = (n: number) => page.locator("#clKpis .cl-k").nth(n);
    await expect(page.locator("#clSub")).toContainText("clientes,");
    await expect(kpi(0)).toHaveAttribute("aria-pressed", "true");
    await expect(kpi(1)).toHaveAttribute("aria-pressed", "false");

    await kpi(2).click(); // Sin locales
    await expect(tab(page, "Sin locales")).toHaveAttribute("aria-selected", "true");
    await expect(kpi(2)).toHaveAttribute("aria-pressed", "true");
    await expect(filas(page).first()).toContainText("Sin locales activos");
    for (const t of await filas(page).locator(".cl-loc").allInnerTexts()) expect(t).toContain("Sin locales activos");

    await kpi(3).click(); // En plan
    await expect(tab(page, "En plan")).toHaveAttribute("aria-selected", "true");
    for (const t of await filas(page).allInnerTexts()) expect(t).toContain("En plan");

    await kpi(1).click(); // Locales activos: lleva a Activos sin quedar marcado
    await expect(tab(page, "Activos")).toHaveAttribute("aria-selected", "true");
    await expect(kpi(1)).toHaveAttribute("aria-pressed", "false");
    await expect(kpi(0)).toHaveAttribute("aria-pressed", "true");

    await tab(page, "Inactivos").click();
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page).first()).toContainText("E2E Lista 02");
    await expect(filas(page).first().locator(".pill")).toHaveText("Inactivo");

    await tab(page, "Activos").click();
    for (const t of await filas(page).locator(".pill.ok, .pill.off").allInnerTexts()) expect(t).toBe("Activo");

    await tab(page, "Todos").click();
    const total = Number(await tab(page, "Todos").locator(".num").innerText());
    await expect(page.locator("#clPager > .num")).toHaveText(`1–25 de ${total}`);
  });

  test("busca por RUT con y sin puntos, y avisa cuando no hay resultados", async ({ page }) => {
    await lista(page);
    await page.locator("#clQ").fill(VOL.rut);
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page).first()).toContainText(VOL.fant);
    await page.locator("#clQ").fill(VOL.rut.replace(/\./g, ""));
    await expect(filas(page)).toHaveCount(1);
    await page.locator("#clQ").fill(VOL.rut.replace(/[.-]/g, "").slice(0, 6));
    await expect(filas(page).first()).toContainText(VOL.fant);
    await page.locator("#clQ").fill("limitada");
    await expect(filas(page).first()).toContainText(VOL.fant);
    await page.locator("#clQ").fill("zzz no existe");
    await expect(page.locator("#clRows .v-empty")).toContainText("No hay clientes con esa búsqueda");
    await expect(page.locator("#clPager > .num")).toHaveText("0–0 de 0");
  });

  test("ordena por locales, nombre y última visita, y pagina de a 25", async ({ page }) => {
    await lista(page);
    await expect(filas(page).first()).toContainText(VOL.fant); // Más locales: 12
    await elegir(page, "#clSort", "Nombre A–Z");
    const nombres = await filas(page).locator(".cl-name").allInnerTexts();
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, "es")));
    await elegir(page, "#clSort", "Última visita");
    await expect(filas(page).first()).toContainText(VOL.fant); // Completada ayer
    await elegir(page, "#clSort", "Más locales");

    await tab(page, "Todos").click();
    const total = Number(await tab(page, "Todos").locator(".num").innerText());
    expect(total).toBeGreaterThan(25);
    await expect(filas(page)).toHaveCount(25);
    await expect(page.locator("#clPager > .num")).toHaveText(`1–25 de ${total}`);
    await page.getByRole("button", { name: "Página siguiente" }).click();
    await expect(page.locator("#clPager > .num")).toHaveText(`26–${Math.min(50, total)} de ${total}`);
    await page.getByRole("button", { name: "Página anterior" }).click();
    await expect(page.locator("#clPager > .num")).toHaveText(`1–25 de ${total}`);
    await expect(page.locator("#clPager").locator("select, [role=combobox]")).toHaveCount(0);
  });

  test("toda la fila abre la ficha", async ({ page }) => {
    await lista(page);
    await page.locator("#clQ").fill(VOL.fant);
    await filas(page).first().locator("td").nth(3).click();
    await expect(page).toHaveURL(new RegExp(`/admin/clientes/${idVol}$`));
    await expect(page.locator("#cdTitle")).toHaveText(VOL.fant);
  });
});

test.describe("Clientes · ficha", () => {
  test("Editar cliente: RUT repetido da error y el guardado funciona", async ({ page }) => {
    await ficha(page);
    await page.locator("#cdEdit").click();
    const hoja = page.locator("#mCli");
    await expect(hoja.locator("#mCliT")).toHaveText("Editar cliente");
    await hoja.locator("#cfRut").fill(rut(60000000).replace(/\./g, ""));
    await hoja.locator("#cfSubmit").click();
    await expect(hoja.locator("#cfRutMsg")).toHaveText("Ese RUT ya es de E2E Lista 01.");
    await hoja.locator("#cfRut").fill(VOL.rut.slice(0, -1) + (VOL.rut.endsWith("1") ? "2" : "1"));
    await hoja.locator("#cfSubmit").click();
    await expect(hoja.locator("#cfRutMsg")).toHaveText("El RUT no es válido. Revisa el dígito verificador.");
    await hoja.locator("#cfRut").fill(VOL.rut.replace(/\./g, ""));
    await hoja.locator("#cfRut").blur();
    await expect(hoja.locator("#cfRut")).toHaveValue(VOL.rut);
    await hoja.locator("#cfGar").fill("doce");
    await hoja.locator("#cfSubmit").click();
    await expect(hoja.locator("#cfGarMsg")).toHaveText("Usa solo números de meses, por ejemplo 12.");
    await hoja.locator("#cfGar").fill("12");
    await hoja.locator("#cfNotas").fill("Notas E2E de la ficha");
    await hoja.locator("#cfSubmit").click();
    await expect(hoja).toBeHidden();
    await expect(page.getByText(`${VOL.fant} actualizado.`)).toBeVisible();
    await expect(page.locator(".cd-facts")).toContainText("Notas E2E de la ficha");
    await expect(page.locator(".cd-facts")).toContainText("12 meses desde la instalación");
  });

  test("Editar sus locales lleva a Sucursales filtrado por el cliente", async ({ page }) => {
    await ficha(page);
    await page.locator("#cdSuc").click();
    await expect(page).toHaveURL(new RegExp(`/admin/sucursales\\?cliente=${idVol}$`));
    await expect(page.getByText("Tienda V01").first()).toBeVisible();
    await expect(page.getByText("Tienda E2E Centro")).toHaveCount(0);
  });

  test("el chip de estado filtra el historial y se quita con su ✕", async ({ page }) => {
    await ficha(page);
    await expect(page.locator("#cdHN")).toHaveText("20 en total");
    await expect(page.locator("#cdHChips")).toBeHidden();
    await page.locator(".cd-e", { hasText: "Cancelada" }).click();
    await expect(page.locator(".cd-e", { hasText: "Cancelada" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cdHChips .fchip")).toContainText("Estado: Cancelada");
    await expect(page.locator("#cdHN")).toHaveText("2 de 20");
    await expect(page.locator("#cdHRows tr")).toHaveCount(2);
    for (const t of await page.locator("#cdHRows .pill").allInnerTexts()) expect(t).toBe("Cancelada");
    await page.getByRole("button", { name: "Quitar filtro de estado" }).click();
    await expect(page.locator("#cdHChips")).toBeHidden();
    await expect(page.locator("#cdHN")).toHaveText("20 en total");
  });

  test("el historial pagina de a 15 y la búsqueda vuelve a la página 1", async ({ page }) => {
    await ficha(page);
    const pager = page.locator("#cdHPager > .num");
    await expect(pager).toHaveText("1–15 de 20");
    await expect(page.locator("#cdHRows tr")).toHaveCount(15);
    await page.locator("#cdHPager").getByRole("button", { name: "Página siguiente" }).click();
    await expect(pager).toHaveText("16–20 de 20");
    await page.locator("#cdQ").fill("Tienda V0");
    await expect(pager).toHaveText(/^1–\d+ de \d+$/);
    await expect(page.locator("#cdHPager .v-pager-btns .num")).toHaveText(/^1 \/ /);
    await page.locator("#cdQ").fill("nada que calce");
    await expect(page.locator("#cdHRows .v-empty")).toHaveText("No hay visitas con esa búsqueda.");
    await expect(page.locator("#cdHPager").locator("select, [role=combobox]")).toHaveCount(0);
  });

  test("Ver las 12 tiendas y Ver solo las 10", async ({ page }) => {
    await ficha(page);
    const tabla = page.locator(".cd-t tbody tr");
    await expect(tabla).toHaveCount(10);
    await expect(page.locator(".pv-tag", { hasText: "activas de" })).toHaveText("12 activas de 12");
    await page.getByRole("button", { name: "Ver las 12 tiendas" }).click();
    await expect(tabla).toHaveCount(12);
    await page.getByRole("button", { name: "Ver solo las 10 con más visitas" }).click();
    await expect(tabla).toHaveCount(10);
  });

  test("agrega y edita una marca; el nombre repetido da error", async ({ page }) => {
    await ficha(page);
    await page.getByRole("button", { name: "Agregar marca" }).click();
    const m = page.locator("#mMarca");
    await m.locator("#mkSubmit").click();
    await expect(m.locator("#mkNameMsg")).toHaveText("Escribe el nombre de la marca.");
    await m.locator("#mkName").fill("volumen e2e");
    await m.locator("#mkSubmit").click();
    await expect(m.locator("#mkNameMsg")).toHaveText("Ese cliente ya tiene una marca con ese nombre.");
    await m.locator("#mkName").fill("Marca Dos E2E");
    await m.locator("#mkSubmit").click();
    await expect(m).toBeHidden();
    await expect(page.getByText("Marca Marca Dos E2E creada.")).toBeVisible();
    const marcas = page.locator("section[aria-labelledby=cdBT] .cd-list");
    await expect(marcas).toContainText("Marca Dos E2E");
    await page.getByRole("button", { name: "Editar Marca Dos E2E" }).click();
    await expect(m.locator("#mMarcaT")).toHaveText("Editar marca");
    await m.locator("#mkName").fill("Marca Tres E2E");
    await m.locator("#mkSubmit").click();
    await expect(m).toBeHidden();
    await expect(marcas).toContainText("Marca Tres E2E");
    await expect(marcas).not.toContainText("Marca Dos E2E");
  });

  test("agrega un contacto (correo y teléfono inválidos dan error) y lo quita", async ({ page }) => {
    await ficha(page);
    await expect(page.locator(".cd-empty", { hasText: "Todavía no tiene contactos" })).toBeVisible();
    await page.locator("#cdAddCon").click();
    const m = page.locator("#mCon");
    await m.locator("#ctName").fill("Ana E2E Contacto");
    await m.locator("#ctMail").fill("ana@");
    await m.locator("#ctTel").fill("12 34");
    await m.getByRole("button", { name: "Guardar contacto" }).click();
    await expect(m.locator("#ctMailMsg")).toHaveText("Ese correo no es válido.");
    await expect(m.locator("#ctTelMsg")).toContainText("Escribe los 9 dígitos que van después de +56");
    await m.locator("#ctMail").fill("ana.e2e@example.com");
    await m.locator("#ctTel").fill("9 1234 5678");
    await m.locator("#ctCargo").fill("Jefa de prevención");
    await m.locator("#ctActas").check();
    await m.getByRole("button", { name: "Guardar contacto" }).click();
    await expect(m).toBeHidden();
    await expect(page.getByText("Contacto Ana E2E Contacto agregado.")).toBeVisible();
    const lista = page.locator("section[aria-labelledby=cdCT] .cd-list");
    await expect(lista).toContainText("Ana E2E Contacto");
    await expect(lista).toContainText("Jefa de prevención");
    await expect(lista).toContainText("ana.e2e@example.com, +56 9 1234 5678 · recibe actas");
    await page.getByRole("button", { name: "Quitar Ana E2E Contacto" }).click();
    await expect(page.getByText("Ana E2E Contacto quitado de los contactos.")).toBeVisible();
    await expect(page.locator(".cd-empty", { hasText: "Todavía no tiene contactos" })).toBeVisible();
  });

  test("el enlace de problemas lleva a Problemas filtrado por el cliente", async ({ page }) => {
    await ficha(page);
    await expect(page.locator("#cdKpis .pv-kpi.red")).toContainText("Problemas sin resolver");
    await page.locator("[data-cdprob]").click();
    await expect(page).toHaveURL(new RegExp(`/admin/problemas\\?cliente=${idVol}$`));
    await expect(page.getByText(`Cliente: ${VOL.fant}`)).toBeVisible();
  });
});
