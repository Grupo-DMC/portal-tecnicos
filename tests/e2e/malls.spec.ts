import { expect, test, type Page } from "@playwright/test";
import sql from "mssql";
import { BASE_E2E, configBd } from "./base";
import { elegir, entrarComo, opcionesDe } from "./ayuda";
import { T } from "@/lib/db/esquema";

// Malls (panel-operacion.html › section[data-view="malls"], [data-view="mall"], #mMall, #mMallT2 y #mSuc):
// indicadores, búsqueda, región, orden y páginas de la lista; los formularios del mall; las tiendas del mall
// con «Crear uno nuevo en este mall»; y la ficha con su historial. Los datos son propios (prefijo «E2E Mall»
// y clientes «E2E Malls …») y se borran al final.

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

async function enBase<R = unknown>(texto: string): Promise<R[]> {
  const pool = await new sql.ConnectionPool({ ...configBd()!, database: BASE_E2E, options: { encrypt: true, trustServerCertificate: true } }).connect();
  try {
    return ((await pool.request().batch(texto)).recordset ?? []) as R[];
  } finally {
    await pool.close();
  }
}

const SUR = Array.from({ length: 22 }, (_, i) => `E2E Mall Sur ${String(i + 1).padStart(2, "0")}`);
let idCentro = 0;

test.beforeAll(async () => {
  const sur = SUR.map((n, i) => `(N'${n}', N'Calle Sur ${i + 1}', N'Temuco', N'La Araucanía')`).join(", ");
  await enBase(`
    IF NOT EXISTS (SELECT 1 FROM ${T.mall} WHERE nombre = N'E2E Mall Centro')
    BEGIN
      INSERT INTO ${T.mall} (nombre, direccion, comuna, region) VALUES
        (N'E2E Mall Centro', N'Av. Centro 100', N'Providencia', N'Metropolitana'),
        (N'E2E Mall Otro', N'Av. Otro 200', N'Puerto Montt', N'Los Lagos'),
        (N'E2E Mall Baja', N'Av. Baja 300', N'Maipú', N'Metropolitana'), ${sur};
      INSERT INTO ${T.cliente} (rut, razon_social, nombre_fantasia) VALUES
        ('${rut(61000001)}', N'E2E Malls Uno SpA', N'E2E Malls Uno'), ('${rut(61000002)}', N'E2E Malls Dos SpA', N'E2E Malls Dos');
      INSERT INTO ${T.marca} (cliente_id, nombre) SELECT id, nombre_fantasia FROM ${T.cliente} WHERE nombre_fantasia LIKE N'E2E Malls %';
      DECLARE @t TABLE (cli nvarchar(40), nombre nvarchar(60), mall nvarchar(60), dir nvarchar(60), com nvarchar(40), reg nvarchar(60));
      INSERT INTO @t VALUES
        (N'E2E Malls Uno', N'Uno Centro A', N'E2E Mall Centro', N'Av. Centro 100', N'Providencia', N'Metropolitana'),
        (N'E2E Malls Uno', N'Uno Centro B', N'E2E Mall Centro', N'Av. Centro 100', N'Providencia', N'Metropolitana'),
        (N'E2E Malls Dos', N'Dos Centro', N'E2E Mall Centro', N'Av. Centro 100', N'Providencia', N'Metropolitana'),
        (N'E2E Malls Uno', N'Uno Otro', N'E2E Mall Otro', N'Av. Otro 200', N'Puerto Montt', N'Los Lagos'),
        (N'E2E Malls Uno', N'Uno Baja', N'E2E Mall Baja', N'Av. Baja 300', N'Maipú', N'Metropolitana'),
        (N'E2E Malls Dos', N'Dos Sur', N'E2E Mall Sur 01', N'Calle Sur 1', N'Temuco', N'La Araucanía'),
        (N'E2E Malls Uno', N'Uno Calle', NULL, N'Calle Uno 1', N'Santiago', N'Metropolitana'),
        (N'E2E Malls Uno', N'Uno Calle Dos', NULL, N'Calle Uno 2', N'Santiago', N'Metropolitana'),
        (N'E2E Malls Dos', N'Dos Calle', NULL, N'Calle Dos 1', N'Ñuñoa', N'Metropolitana');
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, mall_id, nombre, direccion, comuna, region)
        SELECT c.id, mk.id, ml.id, t.nombre, t.dir, t.com, t.reg
          FROM @t t JOIN ${T.cliente} c ON c.nombre_fantasia = t.cli JOIN ${T.marca} mk ON mk.cliente_id = c.id
          LEFT JOIN ${T.mall} ml ON ml.nombre = t.mall;
      DECLARE @tec bigint = (SELECT TOP 1 id FROM ${T.tecnico} ORDER BY id);
      -- 22 visitas en el Centro: 18 de Uno (14 completadas, 2 programadas, 2 canceladas) y 4 completadas de Dos.
      INSERT INTO ${T.visita} (cliente_id, sucursal_id, tecnico_id, motivo_codigo, estado, fecha_programada, trabajo_solicitado)
        SELECT s.cliente_id, s.id, @tec, 'VISITA', v.estado, DATEADD(day, v.d, CAST(SYSDATETIME() AS date)), N'Revisión E2E Mall'
          FROM (VALUES (N'Uno Centro A','COMPLETADA',-3),(N'Uno Centro A','COMPLETADA',-20),(N'Uno Centro A','COMPLETADA',-40),
                       (N'Uno Centro A','COMPLETADA',-60),(N'Uno Centro A','COMPLETADA',-80),(N'Uno Centro A','COMPLETADA',-100),
                       (N'Uno Centro A','COMPLETADA',-120),(N'Uno Centro B','COMPLETADA',-140),(N'Uno Centro B','COMPLETADA',-160),
                       (N'Uno Centro B','COMPLETADA',-180),(N'Uno Centro B','COMPLETADA',-200),(N'Uno Centro B','COMPLETADA',-220),
                       (N'Uno Centro B','COMPLETADA',-240),(N'Uno Centro B','COMPLETADA',-260),(N'Uno Centro A','PROGRAMADA',5),
                       (N'Uno Centro B','PROGRAMADA',9),(N'Uno Centro A','CANCELADA',-30),(N'Uno Centro B','CANCELADA',-50),
                       (N'Dos Centro','COMPLETADA',-10),(N'Dos Centro','COMPLETADA',-70),(N'Dos Centro','COMPLETADA',-130),
                       (N'Dos Centro','COMPLETADA',-190)) v(tienda, estado, d)
          JOIN ${T.sucursal} s ON s.nombre = v.tienda;
    END;
  `);
  const [fila] = await enBase<{ id: number }>(`SELECT id FROM ${T.mall} WHERE nombre = N'E2E Mall Centro'`);
  idCentro = Number(fila.id);
});

test.afterAll(async () => {
  await enBase(`
    DECLARE @c TABLE (id bigint);
    INSERT INTO @c SELECT id FROM ${T.cliente} WHERE nombre_fantasia LIKE N'E2E Malls %';
    DECLARE @v TABLE (id bigint);
    INSERT INTO @v SELECT id FROM ${T.visita} WHERE cliente_id IN (SELECT id FROM @c);
    DELETE FROM ${T.visita_estado_historial} WHERE visita_id IN (SELECT id FROM @v);
    DELETE FROM ${T.visita_motivo} WHERE visita_id IN (SELECT id FROM @v);
    DELETE FROM ${T.visita} WHERE id IN (SELECT id FROM @v);
    DELETE FROM ${T.sucursal} WHERE cliente_id IN (SELECT id FROM @c);
    DELETE FROM ${T.marca} WHERE cliente_id IN (SELECT id FROM @c);
    DELETE FROM ${T.cliente} WHERE id IN (SELECT id FROM @c);
    DELETE FROM ${T.cambio_estado} WHERE entidad = 'mall' AND entidad_id IN (SELECT id FROM ${T.mall} WHERE nombre LIKE N'E2E Mall %');
    DELETE FROM ${T.mall} WHERE nombre LIKE N'E2E Mall %';
  `).catch((e) => console.warn("No se pudo limpiar Malls E2E:", e));
});

async function lista(page: Page) {
  await entrarComo(page, "admin");
  await page.goto("/admin/malls");
  await expect(page.locator("#maKpis")).toBeVisible();
}
const filas = (page: Page) => page.locator("#maRows tr");
const kpi = (page: Page, n: number) => page.locator("#maKpis .cl-k").nth(n);
const aviso = (page: Page) => page.getByRole("status");
const filaDe = (page: Page, nombre: string) => filas(page).filter({ has: page.locator(".cl-name", { hasText: new RegExp(`^${nombre}$`) }) });

test.describe("Malls · lista", () => {
  test("cada indicador filtra la tabla y al tocarlo de nuevo se quita", async ({ page }) => {
    await lista(page);
    await expect(page.locator("#maSub")).toHaveText(/^\d+ malls? activos? en \d+ regiones\.$/);
    for (let i = 0; i < 4; i++) await expect(kpi(page, i)).toHaveAttribute("aria-pressed", "false");
    const total = await page.locator("#maPager > .num").innerText();

    await kpi(page, 1).click(); // Con tiendas
    await expect(kpi(page, 1)).toHaveAttribute("aria-pressed", "true");
    for (const t of await filas(page).locator("td.cl-loc").allInnerTexts()) expect(t).not.toContain("Sin tiendas");

    await kpi(page, 2).click(); // Sin tiendas
    await expect(kpi(page, 2)).toHaveAttribute("aria-pressed", "true");
    await expect(kpi(page, 1)).toHaveAttribute("aria-pressed", "false");
    for (const t of await filas(page).locator("td.cl-loc").allInnerTexts()) expect(t).toContain("Sin tiendas");

    await kpi(page, 3).click(); // Fuera de Santiago
    for (const t of await filas(page).locator("td:nth-child(2) .sub").allInnerTexts()) expect(t).not.toBe("Metropolitana");

    await kpi(page, 0).click(); // Activos
    for (const t of await filas(page).locator(".pill").allInnerTexts()) expect(t).toBe("Activo");
    await kpi(page, 0).click();
    await expect(kpi(page, 0)).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#maPager > .num")).toHaveText(total);
  });

  test("búsqueda con «/», región con chip y los tres órdenes", async ({ page }) => {
    await lista(page);
    // El atajo escucha desde que la página termina de hidratarse: se reintenta la tecla
    // en vez de pulsarla una sola vez apenas aparece la tabla.
    await expect(async () => {
      await page.locator("body").press("/");
      await expect(page.locator("#maQ")).toBeFocused({ timeout: 500 });
    }).toPass();
    // Si un reintento llegó con el foco ya puesto, escribió «/» en la caja.
    await page.locator("#maQ").fill("");
    await page.keyboard.type("e2e mall centro");
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page).first()).toContainText("Av. Centro 100");
    await page.fill("#maQ", "zzzz");
    await expect(page.locator("#maRows .v-empty")).toContainText("No hay malls con esa búsqueda");
    await page.fill("#maQ", "");

    await elegir(page, "#maReg", "Los Lagos");
    await expect(page.locator("#maActive .fchip")).toContainText("Región: Los Lagos");
    for (const t of await filas(page).locator("td:nth-child(2) .sub").allInnerTexts()) expect(t).toBe("Los Lagos");
    await page.locator("#maActive .fchip button").click();
    await expect(page.locator("#maActive")).toBeHidden();
    await expect(page.locator("#maReg")).toHaveValue("Todas las regiones");

    const numeros = async () => (await filas(page).locator("td.cl-loc > b").allInnerTexts()).map(Number);
    const tiendas = await numeros(); // Más tiendas, por defecto
    expect(tiendas).toEqual([...tiendas].sort((a, b) => b - a));
    await elegir(page, "#maSort", "Nombre A–Z");
    const nombres = await filas(page).locator(".cl-name").allInnerTexts();
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, "es")));
    await page.fill("#maQ", "E2E Mall");
    await elegir(page, "#maSort", "Más visitas");
    await expect(filas(page).first().locator(".cl-name")).toHaveText("E2E Mall Centro");
    await expect(filas(page).first().locator("td.cl-loc .sub")).toHaveText("18 visitas hechas");
  });

  test("pagina de a 20 y la fila abre la ficha", async ({ page }) => {
    await lista(page);
    const pager = page.locator("#maPager > .num");
    await expect(pager).toHaveText(/^1–20 de (\d+)$/);
    const total = Number((await pager.innerText()).split(" de ")[1]);
    expect(total).toBeGreaterThan(20);
    await expect(filas(page)).toHaveCount(20);
    await page.locator("#maPager").getByRole("button", { name: "Página siguiente" }).click();
    await expect(pager).toHaveText(`21–${Math.min(40, total)} de ${total}`);

    await page.fill("#maQ", "E2E Mall Centro");
    await filaDe(page, "E2E Mall Centro").locator("td").nth(1).click();
    await expect(page).toHaveURL(new RegExp(`/admin/malls/${idCentro}$`));
    await expect(page.locator("#mdTitle")).toHaveText("E2E Mall Centro");
  });

  test("crear: nombre repetido da error y la comuna llena la región", async ({ page }) => {
    await lista(page);
    await page.click("#maNewBtn");
    const hoja = page.locator("#mMall");
    await expect(hoja.locator("#mMallT")).toHaveText("Nuevo mall");
    await page.click("#mfSubmit");
    await expect(hoja.locator("#mfNameMsg")).toHaveText("Escribe el nombre del mall.");
    await expect(hoja.locator("#mfDirMsg")).toHaveText("Escribe la dirección: sus tiendas la usan.");
    await expect(hoja.locator("#mfComMsg")).toHaveText("Escribe la comuna.");
    await page.fill("#mfName", "e2e mall CENTRO");
    await page.fill("#mfDir", "Av. Nueva 1");
    await page.fill("#mfCom", "Puerto Varas");
    await expect(page.locator("#mfReg")).toHaveValue("Los Lagos");
    await page.click("#mfSubmit");
    await expect(hoja.locator("#mfNameMsg")).toHaveText("Ya existe un mall con ese nombre.");
    await page.fill("#mfName", "E2E Mall Nuevo");
    await page.click("#mfSubmit");
    await expect(aviso(page)).toHaveText("E2E Mall Nuevo creado. Ahora agrégale sus tiendas.");
    await expect(hoja).toBeHidden();
    const [m] = await enBase<{ region: string }>(`SELECT region FROM ${T.mall} WHERE nombre = N'E2E Mall Nuevo'`);
    expect(m.region).toBe("Los Lagos");
  });

  test("desactivar un mall con tiendas activas pide una segunda confirmación", async ({ page }) => {
    await lista(page);
    await page.fill("#maQ", "E2E Mall Baja");
    await filaDe(page, "E2E Mall Baja").getByRole("button", { name: "Editar E2E Mall Baja" }).click();
    await page.locator('#mMall input[value="inactivo"]').check();
    await page.fill("#mfWhy", "Cerró el centro comercial");
    await page.click("#mfSubmit");
    await expect(page.locator("#mfProp")).toContainText("Ojo: tiene 1 tienda activa. Las tiendas siguen activas");
    const [antes] = await enBase<{ activo: boolean }>(`SELECT activo FROM ${T.mall} WHERE nombre = N'E2E Mall Baja'`);
    expect(antes.activo).toBe(true);
    await page.click("#mfSubmit");
    await expect(aviso(page)).toHaveText("E2E Mall Baja actualizado.");
    const [despues] = await enBase<{ activo: boolean }>(`SELECT activo FROM ${T.mall} WHERE nombre = N'E2E Mall Baja'`);
    expect(despues.activo).toBe(false);
  });
});

test.describe("Malls · tiendas del mall", () => {
  test("agregar por cliente y por palabra, otra de otro mall desactivada, quitar y deshacer, guardar", async ({ page }) => {
    await lista(page);
    await page.fill("#maQ", "E2E Mall Sur 01");
    await filaDe(page, "E2E Mall Sur 01").getByRole("button", { name: "Tiendas de E2E Mall Sur 01" }).click();
    const hoja = page.locator("#mMallT2");
    await expect(hoja.locator("#mtTitle")).toHaveText("E2E Mall Sur 01");
    await expect(hoja.locator("#mtSum")).toHaveText("Sin cambios");
    await expect(hoja.locator("#mtSubmit")).toBeDisabled();
    await expect(hoja.locator("#mtN")).toHaveText("1");

    // Quitar la que está y deshacerlo eligiéndola de nuevo.
    await hoja.locator("#mtList li", { hasText: "E2E Malls Dos" }).getByRole("button").click();
    await expect(hoja.locator("#mtSum")).toHaveText("1 por quitar");
    await expect(hoja.locator("#mtList .mt-empty")).toContainText("Este mall todavía no tiene tiendas");
    await elegir(hoja, "#mtCli", "E2E Malls Dos");
    await elegir(hoja, "#mtAdd", /Dos Sur|E2E Mall Sur 01/);
    await expect(hoja.locator("#mtSum")).toHaveText("Sin cambios");
    await expect(hoja.locator("#mtSubmit")).toBeDisabled();

    // Por cliente: la de otro mall aparece desactivada.
    await elegir(hoja, "#mtCli", "E2E Malls Uno");
    const enOtroMall = (await opcionesDe(hoja, "#mtAdd")).filter((o) => o.texto.includes("(ya está en E2E Mall Otro)"));
    expect(enOtroMall.map((o) => o.deshabilitada)).toEqual([true]);
    await expect(hoja.locator("#mtAddHint")).toContainText("en otro mall: primero hay que quitarlas de allá.");
    await elegir(hoja, "#mtAdd", "Uno Calle");
    await expect(hoja.locator("#mtList li.new")).toContainText("Se agrega al guardar");

    // Por palabra.
    await hoja.locator("#mtByWord").check();
    await expect(hoja.locator("#mtRes")).toContainText("Escribe al menos 2 letras.");
    await hoja.locator("#mtWord").fill("dos ca");
    await hoja.locator("#mtRes button", { hasText: "Dos Calle" }).click();
    await expect(hoja.locator("#mtSum")).toHaveText("2 por agregar");

    // Quitar la que estaba.
    await hoja.locator("#mtList li:not(.new)", { hasText: "E2E Malls Dos" }).getByRole("button").click();
    await expect(hoja.locator("#mtSum")).toHaveText("2 por agregar, 1 por quitar");
    await hoja.locator("#mtSubmit").click();
    await expect(aviso(page)).toHaveText("E2E Mall Sur 01: 2 tiendas agregadas, 1 tienda quitada.");

    const filasBd = await enBase<{ nombre: string; mall: string | null; direccion: string; comuna: string; region: string }>(
      `SELECT s.nombre, m.nombre AS mall, s.direccion, s.comuna, s.region FROM ${T.sucursal} s LEFT JOIN ${T.mall} m ON m.id = s.mall_id
        WHERE s.cliente_id IN (SELECT id FROM ${T.cliente} WHERE nombre_fantasia LIKE N'E2E Malls %') AND s.direccion IN (N'Calle Sur 1', N'Calle Dos 1', N'Calle Uno 1')`
    );
    const enSur = filasBd.filter((f) => f.mall === "E2E Mall Sur 01");
    expect(enSur).toHaveLength(2);
    for (const f of enSur) expect([f.direccion, f.comuna, f.region]).toEqual(["Calle Sur 1", "Temuco", "La Araucanía"]);
    expect(filasBd.filter((f) => f.mall === null)).toHaveLength(1); // la que se quitó queda a la calle
  });

  test("«Crear uno nuevo en este mall»: ubicación bloqueada, se crea y vuelve con lo pendiente", async ({ page }) => {
    await lista(page);
    await page.fill("#maQ", "E2E Mall Sur 02");
    await filaDe(page, "E2E Mall Sur 02").getByRole("button", { name: "Tiendas de E2E Mall Sur 02" }).click();
    const hoja = page.locator("#mMallT2");
    await elegir(hoja, "#mtCli", "E2E Malls Uno");
    await elegir(hoja, "#mtAdd", "Uno Calle Dos");
    await expect(hoja.locator("#mtSum")).toHaveText("1 por agregar");

    await hoja.locator("#mtNew").click();
    const suc = page.locator("#mSuc");
    await expect(suc.locator("#mSucT")).toHaveText("Nueva sucursal");
    await expect(suc.locator("#scCli")).toHaveValue("E2E Malls Uno");
    await expect(suc.locator("#scMall")).toHaveValue("E2E Mall Sur 02");
    await expect(suc.locator("#scDir")).toHaveValue("Calle Sur 2");
    await expect(suc.locator("#scDir")).toHaveAttribute("readonly", "");
    await expect(suc.locator("#scCom")).toHaveValue("Temuco");
    await expect(suc.locator("#scReg")).toBeDisabled();
    await expect(suc.locator("#scName")).toHaveValue("E2E Mall Sur 02");
    await suc.locator("#scTel").fill("12");
    await suc.locator("#scSubmit").click();
    await expect(suc.locator("#scTelMsg")).toContainText("Escribe los 9 dígitos que van después de +56");
    await suc.locator("#scTel").fill("9 1234 5678");
    await suc.locator("#scSubmit").click();
    await expect(aviso(page)).toHaveText("Sucursal E2E Mall Sur 02 creada para E2E Malls Uno.");

    await expect(hoja.locator("#mtTitle")).toHaveText("E2E Mall Sur 02");
    await expect(hoja.locator("#mtSum")).toHaveText("1 por agregar");
    await expect(hoja.locator("#mtN")).toHaveText("2");
    await expect(hoja.locator("#mtList li.new")).toHaveCount(1);
    const [s] = await enBase<{ telefono: string; direccion: string }>(
      `SELECT s.telefono, s.direccion FROM ${T.sucursal} s JOIN ${T.mall} m ON m.id = s.mall_id WHERE m.nombre = N'E2E Mall Sur 02'`
    );
    expect(s).toEqual({ telefono: "+56 9 1234 5678", direccion: "Calle Sur 2" });
  });
});

test.describe("Malls · ficha", () => {
  test("un cliente filtra el historial con su chip, el estado filtra y pagina de a 15", async ({ page }) => {
    await entrarComo(page, "admin");
    await page.goto(`/admin/malls/${idCentro}`);
    await expect(page.locator("#mdTitle")).toHaveText("E2E Mall Centro");
    await expect(page.locator(".vd-meta")).toHaveText("Av. Centro 100, Providencia, Metropolitana. 3 tiendas activas de 2 clientes.");
    await expect(page.locator("#mdKpis .pv-kpi").first()).toContainText("22");
    await expect(page.locator("#mdKpis")).toContainText("18 de 22");
    await expect(page.locator(".ma-stores li")).toHaveCount(3);
    await expect(page.locator(".sd-months .cd-m")).toHaveCount(12);

    const hn = page.locator("#mdHN");
    const pager = page.locator("#mdHPager > .num");
    await expect(hn).toHaveText("22 en total");
    await expect(pager).toHaveText("1–15 de 22");
    await page.locator("#mdHPager").getByRole("button", { name: "Página siguiente" }).click();
    await expect(pager).toHaveText("16–22 de 22");

    const dos = page.locator(".ma-cli button", { hasText: "E2E Malls Dos" });
    await dos.click();
    await expect(dos).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#mdChips .fchip")).toContainText("Cliente: E2E Malls Dos");
    await expect(hn).toHaveText("4 de 22");
    await expect(page.locator("#mdHRows tr")).toHaveCount(4);
    await page.locator("#mdChips .fchip button").click();
    await expect(dos).toHaveAttribute("aria-pressed", "false");
    await expect(hn).toHaveText("22 en total");

    await elegir(page, "#mdEst", "Programada");
    await expect(hn).toHaveText("2 de 22");
    for (const t of await page.locator("#mdHRows .pill").allInnerTexts()) expect(t).toBe("Programada");
    await page.fill("#mdQ", "zzzz");
    await expect(page.locator("#mdHRows .v-empty")).toContainText("No hay visitas con esa búsqueda.");
  });

  test("editar la dirección de un mall con tiendas la cambia en todas", async ({ page }) => {
    await entrarComo(page, "admin");
    await page.goto(`/admin/malls/${idCentro}`);
    await page.click("#mdEdit");
    await expect(page.locator("#mMallSub")).toHaveText("Si cambias la dirección, comuna o región, también cambia en sus 3 tiendas.");
    await page.fill("#mfDir", "Av. Centro 999");
    await page.click("#mfSubmit");
    await expect(aviso(page)).toHaveText("E2E Mall Centro actualizado.");
    await expect(page.locator(".vd-meta")).toContainText("Av. Centro 999, Providencia");
    const dirs = await enBase<{ direccion: string }>(`SELECT direccion FROM ${T.sucursal} WHERE mall_id = ${idCentro}`);
    expect(dirs.map((d) => d.direccion)).toEqual(["Av. Centro 999", "Av. Centro 999", "Av. Centro 999"]);
  });
});
