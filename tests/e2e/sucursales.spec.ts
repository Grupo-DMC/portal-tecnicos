import { expect, test, type Page } from "@playwright/test";
import sql from "mssql";
import { BASE_E2E, configBd } from "./base";
import { elegir, entrarComo, opcionesDe } from "./ayuda";
import { T } from "@/lib/db/esquema";

// Sucursales (panel-operacion.html › section[data-view="sucursales"], [data-view="sucursal"], #mSuc,
// #mSucMass, #mSCon y #sdVisit): indicadores, búsqueda, los 8 filtros con sus chips, páginas de 20, Nueva y
// Editar sucursal, alta masiva, la ficha con contactos e historial, y «Agendar visita». Los datos son propios
// (prefijo «E2E Suc») y se borran al final.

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

let idUno = 0;
let idTienda = 0;

test.beforeAll(async () => {
  // Por si una corrida anterior se cortó antes de limpiar.
  await limpiar();
  const calles = Array.from({ length: 23 }, (_, i) => `(N'Uno Calle ${String(i + 1).padStart(2, "0")}', N'Calle Uno ${i + 1}')`).join(", ");
  await enBase(`
    IF NOT EXISTS (SELECT 1 FROM ${T.cliente} WHERE nombre_fantasia = N'E2E Suc Uno')
    BEGIN
      INSERT INTO ${T.mall} (nombre, direccion, comuna, region) VALUES (N'E2E Suc Mall', N'Av. Mall 500', N'Providencia', N'Metropolitana');
      INSERT INTO ${T.cliente} (rut, razon_social, nombre_fantasia, plan_calibracion, garantia_meses) VALUES
        ('${rut(62000001)}', N'E2E Suc Uno SpA', N'E2E Suc Uno', 1, 12),
        ('${rut(62000002)}', N'E2E Suc Dos SpA', N'E2E Suc Dos', 0, NULL);
      INSERT INTO ${T.marca} (cliente_id, nombre) SELECT id, nombre_fantasia FROM ${T.cliente} WHERE nombre_fantasia LIKE N'E2E Suc %';
      INSERT INTO ${T.marca} (cliente_id, nombre) SELECT id, N'E2E Suc Marca' FROM ${T.cliente} WHERE nombre_fantasia = N'E2E Suc Uno';
      DECLARE @uno bigint = (SELECT id FROM ${T.cliente} WHERE nombre_fantasia = N'E2E Suc Uno');
      DECLARE @dos bigint = (SELECT id FROM ${T.cliente} WHERE nombre_fantasia = N'E2E Suc Dos');
      DECLARE @mkUno bigint = (SELECT id FROM ${T.marca} WHERE cliente_id = @uno AND nombre = N'E2E Suc Uno');
      DECLARE @mkDos bigint = (SELECT id FROM ${T.marca} WHERE cliente_id = @dos);
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, nombre, direccion, comuna, region)
        SELECT @uno, @mkUno, n, d, N'Santiago', N'Metropolitana' FROM (VALUES ${calles}) x (n, d);
      UPDATE ${T.sucursal} SET remota = 1, fecha_instalacion = DATEADD(day, -30, CAST(SYSDATETIME() AS date))
       WHERE cliente_id = @uno AND nombre = N'Uno Calle 01';
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, mall_id, nombre, direccion, comuna, region)
        SELECT @uno, @mkUno, id, N'E2E Suc Uno · E2E Suc Mall', direccion, comuna, region FROM ${T.mall} WHERE nombre = N'E2E Suc Mall';
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, nombre, direccion, comuna, region, activo, motivo_inactivo)
        VALUES (@uno, @mkUno, N'Uno Baja', N'Calle Baja 1', N'Santiago', N'Metropolitana', 0, N'Cerró el local');
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, nombre, codigo, direccion, comuna, region, remota)
        VALUES (@dos, @mkDos, N'Dos Calle', 'E2E-DOS-1', N'Av. Libertad 10', N'Viña del Mar', N'Valparaíso', 0);
      -- 18 visitas en «Uno Calle 01»: 13 completadas, 3 canceladas, 1 programada y 1 del año pasado.
      DECLARE @tec bigint = (SELECT TOP 1 id FROM ${T.tecnico} WHERE activo = 1 ORDER BY id);
      INSERT INTO ${T.visita} (cliente_id, sucursal_id, tecnico_id, motivo_codigo, estado, fecha_programada, trabajo_solicitado)
        SELECT s.cliente_id, s.id, @tec, 'VISITA', v.estado, DATEADD(day, v.d, CAST(SYSDATETIME() AS date)), N'Revisión E2E Suc'
          FROM (VALUES ('COMPLETADA',-3),('COMPLETADA',-10),('COMPLETADA',-20),('COMPLETADA',-35),('COMPLETADA',-50),
                       ('COMPLETADA',-65),('COMPLETADA',-80),('COMPLETADA',-95),('COMPLETADA',-110),('COMPLETADA',-125),
                       ('COMPLETADA',-140),('COMPLETADA',-155),('CANCELADA',-15),('CANCELADA',-45),('CANCELADA',-75),
                       ('PROGRAMADA',6),('COMPLETADA',-170),('COMPLETADA',-420)) v (estado, d)
          CROSS JOIN ${T.sucursal} s WHERE s.cliente_id = @uno AND s.nombre = N'Uno Calle 01';
      -- Un contacto del cliente: la tienda lo hereda.
      DECLARE @k TABLE (id bigint);
      INSERT INTO ${T.contacto} (nombre, email, activo) OUTPUT INSERTED.id INTO @k VALUES (N'E2E Suc Gerente', 'gerente.e2esuc@example.com', 1);
      INSERT INTO ${T.contacto_cargo} (contacto_id, cargo, alcance_tipo, alcance_id) SELECT id, N'Gerente', 'CLIENTE', @uno FROM @k;
    END;
  `);
  const filas = await enBase<{ n: string; id: number }>(
    `SELECT nombre_fantasia AS n, id FROM ${T.cliente} WHERE nombre_fantasia IN (N'E2E Suc Uno', N'E2E Suc Dos')
     UNION ALL SELECT N'tienda', s.id FROM ${T.sucursal} s JOIN ${T.cliente} c ON c.id = s.cliente_id
      WHERE c.nombre_fantasia = N'E2E Suc Uno' AND s.nombre = N'Uno Calle 01'`
  );
  idUno = Number(filas.find((f) => f.n === "E2E Suc Uno")!.id);
  idTienda = Number(filas.find((f) => f.n === "tienda")!.id);
});

async function limpiar() {
  await enBase(`
    DECLARE @c TABLE (id bigint);
    INSERT INTO @c SELECT id FROM ${T.cliente} WHERE nombre_fantasia LIKE N'E2E Suc %';
    DECLARE @s TABLE (id bigint);
    INSERT INTO @s SELECT id FROM ${T.sucursal} WHERE cliente_id IN (SELECT id FROM @c);
    DECLARE @v TABLE (id bigint);
    INSERT INTO @v SELECT id FROM ${T.visita} WHERE cliente_id IN (SELECT id FROM @c);
    DELETE FROM ${T.visita_estado_historial} WHERE visita_id IN (SELECT id FROM @v);
    DELETE FROM ${T.visita_motivo} WHERE visita_id IN (SELECT id FROM @v);
    DELETE FROM ${T.visita} WHERE id IN (SELECT id FROM @v);
    DELETE FROM ${T.persona_local} WHERE sucursal_id IN (SELECT id FROM @s);
    DECLARE @k TABLE (id bigint);
    INSERT INTO @k SELECT contacto_id FROM ${T.contacto_cargo}
      WHERE (alcance_tipo = 'SUCURSAL' AND alcance_id IN (SELECT id FROM @s)) OR (alcance_tipo = 'CLIENTE' AND alcance_id IN (SELECT id FROM @c));
    INSERT INTO @k SELECT id FROM ${T.contacto} WHERE nombre LIKE N'E2E Suc %';
    DELETE FROM ${T.contacto_cargo} WHERE contacto_id IN (SELECT id FROM @k);
    DELETE FROM ${T.cambio_estado} WHERE entidad = 'contacto' AND entidad_id IN (SELECT id FROM @k);
    DELETE FROM ${T.contacto} WHERE id IN (SELECT id FROM @k);
    DELETE FROM ${T.cambio_estado} WHERE entidad = 'sucursal' AND entidad_id IN (SELECT id FROM @s);
    DELETE FROM ${T.sucursal} WHERE id IN (SELECT id FROM @s);
    DELETE FROM ${T.marca} WHERE cliente_id IN (SELECT id FROM @c);
    DELETE FROM ${T.cliente} WHERE id IN (SELECT id FROM @c);
    DELETE FROM ${T.mall} WHERE nombre = N'E2E Suc Mall';
  `).catch((e) => console.warn("No se pudo limpiar Sucursales E2E:", e));
}
test.afterAll(limpiar);

async function lista(page: Page, query = "") {
  await entrarComo(page, "admin");
  await page.goto(`/admin/sucursales${query}`);
  await expect(page.locator("#suKpis")).toBeVisible();
}
const filas = (page: Page) => page.locator("#suRows tr.v-row");
const kpi = (page: Page, n: number) => page.locator("#suKpis .cl-k").nth(n);
const aviso = (page: Page) => page.getByRole("status");
const chips = (page: Page) => page.locator("#suActive .fchip");
const pager = (page: Page) => page.locator("#suPager > .num");
const panel = (page: Page) => page.locator("#suFilters");
const hoja = (page: Page) => page.getByRole("dialog");
const msg = (page: Page, id: string) => page.locator(`#${id}`);
/** Elige en cada filtro (por su id) la opción con ese texto y aplica. */
async function filtrar(page: Page, campos: Record<string, string>) {
  if (!(await panel(page).isVisible())) await page.click("#suFiltersBtn");
  for (const [id, texto] of Object.entries(campos)) await elegir(panel(page), `#${id}`, texto);
  await panel(page).getByRole("button", { name: "Ver resultados" }).click();
  await expect(panel(page)).toBeHidden();
}

test.describe.configure({ mode: "serial" });

test.describe("Sucursales · lista", () => {
  test("cada indicador filtra y al tocarlo de nuevo se quita", async ({ page }) => {
    await lista(page);
    await expect(page.locator("#suSub")).toHaveText(/^\d+ sucursal(es)? activas? de \d+ clientes?, en \d+ malls\.$/);
    for (let i = 0; i < 4; i++) await expect(kpi(page, i)).toHaveAttribute("aria-pressed", "false");
    const total = await pager(page).innerText();
    const casos: [number, string, string][] = [
      [1, "Plan: Sí", ".su-tag.cal"],
      [2, "Garantía: Sí", ".su-tag.gar"],
      [3, "Remota: Sí", ".su-tag.rem"],
    ];
    for (const [i, chip, tag] of casos) {
      await kpi(page, i).click();
      await expect(kpi(page, i)).toHaveAttribute("aria-pressed", "true");
      await expect(chips(page)).toHaveText([`${chip}✕`]);
      await expect(page.locator("#suFiltersN")).toHaveText("1");
      await expect(filas(page).first()).toBeVisible();
      // La lista se filtra en el servidor: hasta que llega la respuesta se ven las filas
      // de antes. Se reintenta hasta que todas las visibles lleven la etiqueta.
      await expect(async () => {
        const n = await filas(page).count();
        expect(n).toBeGreaterThan(0);
        expect(await filas(page).locator(tag).count()).toBe(n);
      }).toPass();
      await kpi(page, i).click();
      await expect(kpi(page, i)).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("#suActive")).toBeHidden();
      await expect(pager(page)).toHaveText(total);
    }
    await kpi(page, 0).click(); // Activas: solo limpia, sin chip.
    await expect(kpi(page, 0)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#suActive")).toBeHidden();
    for (const t of await filas(page).locator(".pill").allInnerTexts()) expect(t).toBe("Activa");
  });

  test("el buscador con «/» busca en nombre, cliente, comuna y código", async ({ page }) => {
    await lista(page);
    // El atajo se engancha al hidratar: se reintenta hasta que responda.
    await expect(async () => {
      await page.locator("body").press("/");
      await expect(page.locator("#suQ")).toBeFocused({ timeout: 500 });
    }).toPass();
    await page.keyboard.type("e2e-dos-1");
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page).first().locator(".su-name")).toHaveText("Dos Calle");
    await page.fill("#suQ", "viña del mar e2e");
    await expect(page.locator("#suRows .v-empty")).toContainText("No hay sucursales con esa búsqueda");
    await page.locator("#suRows").getByRole("button", { name: "Quitar filtros" }).click();
    await expect(page.locator("#suQ")).toHaveValue("");
    await page.fill("#suQ", "E2E SUC DOS");
    await expect(filas(page)).toHaveCount(1);
  });

  test("los 8 filtros, con chips, «A la calle» y «Quitar todos»", async ({ page }) => {
    await lista(page);
    await page.click("#suFiltersBtn");
    await expect(panel(page).locator(".su-fgrid .fr")).toHaveCount(8);
    const altos = await panel(page).locator(".su-fgrid [role=combobox]").evaluateAll((s) => s.map((x) => Math.round(x.getBoundingClientRect().height)));
    expect(altos).toHaveLength(8);
    expect(new Set(altos).size).toBe(1);
    await filtrar(page, {
      sfCliente: "E2E Suc Uno",
      sfMall: "A la calle (sin mall)",
      sfRegion: "Metropolitana",
      sfComuna: "Santiago",
      sfGar: "Con garantía vigente",
      sfRem: "Remotas",
      sfPlan: "En plan",
      sfEst: "Activas",
    });
    await expect(page.locator("#suFiltersN")).toHaveText("7");
    await expect(page.locator("#suFiltersBtn")).toHaveClass(/\bon\b/);
    await expect(chips(page)).toHaveText([
      "Cliente: E2E Suc Uno✕",
      "Mall: A la calle✕",
      "Región: Metropolitana✕",
      "Comuna: Santiago✕",
      "Garantía: Sí✕",
      "Remota: Sí✕",
      "Plan: Sí✕",
    ]);
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page).first().locator(".su-name")).toHaveText("Uno Calle 01");
    await chips(page).filter({ hasText: "Remota" }).getByRole("button").click();
    await expect(chips(page)).toHaveCount(6);
    await expect(pager(page)).toHaveText("1–1 de 1");
    await page.locator("#suActive").getByRole("button", { name: "Quitar todos" }).click();
    await expect(page.locator("#suActive")).toBeHidden();

    // A la calle frente al mall, e inactivas.
    await filtrar(page, { sfCliente: "E2E Suc Uno", sfMall: "A la calle (sin mall)" });
    await expect(pager(page)).toHaveText("1–20 de 23");
    await expect(filas(page).locator(".su-loc.calle")).toHaveCount(20);
    await filtrar(page, { sfMall: "E2E Suc Mall" });
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page).first().locator(".su-name")).toHaveText("E2E Suc Mall");
    await expect(filas(page).first().locator(".su-loc")).toHaveText("Dentro del mall");
    await filtrar(page, { sfMall: "Todos", sfEst: "Inactivas" });
    await expect(chips(page)).toHaveText(["Cliente: E2E Suc Uno✕", "Estado: Inactivas✕"]);
    await expect(filas(page)).toHaveCount(1);
    await expect(filas(page).first().locator(".pill")).toHaveText("Inactiva");
    await page.click("#suFiltersBtn");
    await panel(page).getByRole("button", { name: "Limpiar" }).click();
    await expect(page.locator("#suActive")).toBeHidden();
  });

  test("páginas de 20, «Ver sus sucursales» y la fila que abre la ficha", async ({ page }) => {
    await lista(page, `?cliente=${idUno}`);
    await expect(chips(page)).toHaveText(["Cliente: E2E Suc Uno✕"]);
    await expect(pager(page)).toHaveText("1–20 de 24");
    await expect(filas(page)).toHaveCount(20);
    await page.locator("#suPager").getByRole("button", { name: "Página siguiente" }).click();
    await expect(pager(page)).toHaveText("21–24 de 24");
    await expect(filas(page)).toHaveCount(4);
    await page.locator("#suPager").getByRole("button", { name: "Página anterior" }).click();
    const fila = filas(page).filter({ has: page.locator(".su-name", { hasText: /^Uno Calle 01$/ }) });
    await expect(fila.locator(".sub").first()).toHaveText("E2E Suc Uno");
    await expect(fila.locator(".su-dir")).toHaveAttribute("title", "Calle Uno 1");
    await fila.locator("td").nth(2).click();
    await expect(page).toHaveURL(new RegExp(`/admin/sucursales/${idTienda}$`));
    await expect(page.locator("#sdTitle")).toHaveText("Uno Calle 01");
  });
});

test.describe("Sucursales · formularios", () => {
  test("Nueva sucursal: nombre repetido, teléfono de 8 dígitos, fijo válido y con mall", async ({ page }) => {
    await lista(page, `?cliente=${idUno}`);
    await page.click("#suNewBtn");
    const d = hoja(page);
    await expect(d.getByRole("heading", { name: "Nueva sucursal" })).toBeVisible();
    await expect(d.locator("#scCli")).toHaveValue("E2E Suc Uno");
    await expect(d.locator("#scCliHint")).toHaveText("Ya tiene 25 sucursales.");
    await expect(d.locator("#scReg")).toHaveValue("Metropolitana");
    await d.locator("#scName").fill("uno calle 02");
    await d.locator("#scDir").fill("Calle Nueva 9");
    await d.locator("#scCom").fill("Santiago");
    await d.locator("#scTel").fill("2345 6789");
    await d.getByRole("button", { name: "Crear sucursal" }).click();
    await expect(msg(page, "scNameMsg")).toHaveText("Este cliente ya tiene una sucursal con ese nombre.");
    await expect(msg(page, "scTelMsg")).toHaveText("Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789).");
    await d.locator("#scName").fill("E2E Suc Nueva");
    await d.locator("#scTel").fill("2 2345 6789");
    await d.getByRole("button", { name: "Crear sucursal" }).click();
    await expect(aviso(page)).toHaveText("Sucursal E2E Suc Nueva creada para E2E Suc Uno.");
    await expect(d).toHaveCount(0);

    await page.click("#suNewBtn");
    await elegir(d, "#scMall", "E2E Suc Mall");
    await expect(d.locator("#scDir")).toHaveValue("Av. Mall 500");
    await expect(d.locator("#scDir")).toHaveAttribute("readonly", "");
    await expect(d.locator("#scCom")).toHaveAttribute("readonly", "");
    await expect(d.locator("#scReg")).toBeDisabled();
    await elegir(d, "#scMarca", "E2E Suc Marca");
    await expect(d.locator("#scName")).toHaveValue("E2E Suc Marca, E2E Suc Mall");
    await expect(d.locator("#scName")).toHaveAttribute("readonly", "");
    await d.getByRole("button", { name: "Crear sucursal" }).click();
    await expect(aviso(page)).toHaveText("Sucursal E2E Suc Marca, E2E Suc Mall creada para E2E Suc Uno.");
  });

  test("Editar sucursal y cambiarla de cliente", async ({ page }) => {
    await lista(page);
    await page.fill("#suQ", "E2E Suc Nueva");
    await expect(filas(page)).toHaveCount(1);
    await filas(page).first().getByRole("button", { name: "Editar E2E Suc Nueva" }).click();
    const d = hoja(page);
    await expect(d.getByRole("heading", { name: "Editar sucursal" })).toBeVisible();
    await expect(d.locator("#scTel")).toHaveValue("2 2345 6789");
    await elegir(d, "#scCli", "E2E Suc Dos");
    await d.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(aviso(page)).toHaveText("E2E Suc Nueva actualizada.");
    await expect(filas(page).first().locator(".sub").first()).toHaveText("E2E Suc Dos");
  });

  test("Alta masiva: copia el cliente, avisa del repetido y crea las 3 juntas", async ({ page }) => {
    await lista(page);
    await page.click("#suMassBtn");
    const d = hoja(page);
    await expect(d.getByRole("heading", { name: "Alta masiva" })).toBeVisible();
    await elegir(d, "#sm-c0", "E2E Suc Uno");
    await d.locator("#sm-n0").fill("E2E Masa A");
    await d.locator("#sm-d0").fill("Calle Masa 1");
    await d.locator("#sm-o0").fill("Santiago");
    await expect(d.locator(".sm-st").first()).toHaveText("Lista");
    await d.locator("#smAdd").click();
    await expect(d.locator("#sm-c1")).toHaveValue("E2E Suc Uno");
    await expect(d.locator("#sm-n1")).toBeFocused();
    await expect(d.locator(".sm-tg").first()).toHaveAttribute("aria-expanded", "false");
    await d.locator("#sm-n1").fill("e2e masa a");
    await d.locator("#sm-d1").fill("Calle Masa 2");
    await d.locator("#sm-o1").fill("Santiago");
    await expect(d.locator(".sm-it").nth(1).locator("small")).toHaveText("Está repetida en esta carga.");
    await d.locator("#smAdd").click();
    await d.locator("#sm-n2").fill("E2E Masa C");
    await d.locator("#sm-d2").fill("Calle Masa 3");
    await d.locator("#sm-o2").fill("Santiago");
    await expect(d.locator("#smSum")).toHaveText("1 de 3 listas");
    await d.getByRole("button", { name: "Crear 3 sucursales" }).click();
    await expect(aviso(page)).toHaveText("Faltan datos en 2 sucursales. Revisa las marcadas.");
    await expect(d.locator('.sm-tg[aria-expanded="true"]')).toHaveCount(2);
    await d.locator("#sm-n1").fill("E2E Masa B");
    await expect(d.locator("#smSum")).toHaveText("3 de 3 listas");
    await d.getByRole("button", { name: "Crear 3 sucursales" }).click();
    await expect(aviso(page)).toHaveText("3 sucursales creadas.");
    await page.fill("#suQ", "E2E Masa");
    await expect(filas(page)).toHaveCount(3);
  });
});

test.describe("Sucursales · ficha", () => {
  test("Editar, contactos propios y heredados, e historial por estado, año y búsqueda", async ({ page }) => {
    await entrarComo(page, "admin");
    await page.goto(`/admin/sucursales/${idTienda}`);
    await expect(page.locator("#sdTitle")).toHaveText("Uno Calle 01");
    await expect(page.locator(".sd-cli")).toHaveText("E2E Suc Uno");
    await expect(page.locator(".vd-meta")).toHaveText("A la calle. Calle Uno 1, Santiago, Metropolitana.");
    await expect(page.locator("#sdKpis .pv-kpi").first()).toContainText("18");

    await page.click("#sdEdit");
    await expect(hoja(page).getByRole("heading", { name: "Editar sucursal" })).toBeVisible();
    await hoja(page).getByRole("button", { name: "Cancelar" }).click();

    const con = page.locator("section[aria-labelledby='sdCT']");
    await expect(con).toContainText("Todavía no tiene contactos propios.");
    await expect(con).toContainText("E2E Suc Gerente");
    await expect(con).toContainText("Gerente, cliente");
    await page.click("#sdAddCon");
    const m = hoja(page);
    await m.locator("#scnName").fill("E2E Suc Jefa");
    await m.locator("#scnTel").fill("9 8765 4321");
    await m.getByRole("button", { name: "Crear contacto" }).click();
    await expect(msg(page, "scnRolesMsg")).toHaveText("Escribe el cargo en cada fila.");
    await m.locator("#scr-c0").fill("Jefa de tienda");
    await m.getByRole("button", { name: "Crear contacto" }).click();
    await expect(aviso(page)).toHaveText("Contacto E2E Suc Jefa creado con 1 cargo.");
    await expect(con.locator(".cd-list").first()).toContainText("Jefa de tienda. +56 9 8765 4321");
    await con.getByRole("button", { name: "Quitar E2E Suc Jefa" }).click();
    await expect(aviso(page)).toHaveText("E2E Suc Jefa quitado de la tienda.");
    await expect(con).toContainText("Todavía no tiene contactos propios.");

    const hist = page.locator("section[aria-labelledby='sdHT']");
    await expect(page.locator("#sdHN")).toHaveText("18 en total");
    await expect(page.locator("#sdHPager > .num")).toHaveText("1–15 de 18");
    await expect(hist.locator("tbody tr")).toHaveCount(15);
    await page.locator("#sdHPager").getByRole("button", { name: "Página siguiente" }).click();
    await expect(page.locator("#sdHPager > .num")).toHaveText("16–18 de 18");
    await elegir(page, "#sdEst", "Cancelada");
    await expect(page.locator("#sdHN")).toHaveText("3 de 18");
    await expect(hist.locator("tbody .pill")).toHaveText(["Cancelada", "Cancelada", "Cancelada"]);
    await elegir(page, "#sdEst", "Todos los estados");
    const anios = (await opcionesDe(page, "#sdAnio")).map((o) => o.texto);
    expect(anios.length).toBe(3);
    await elegir(page, "#sdAnio", anios[2]);
    await expect(page.locator("#sdHN")).toHaveText("1 de 18");
    await elegir(page, "#sdAnio", "Todos los años");
    await page.fill("#sdQ", "zzzz");
    await expect(hist.locator(".v-empty")).toHaveText("No hay visitas con esa búsqueda.");
  });

  test("Agendar visita: título, sucursal, motivo y contacto precargados; no deja fechas pasadas", async ({ page }) => {
    await entrarComo(page, "admin");
    await page.goto(`/admin/sucursales/${idTienda}`);
    // Un contacto propio para que «Contacto en tienda» venga lleno.
    await page.click("#sdAddCon");
    await hoja(page).locator("#scnName").fill("E2E Suc Encargada");
    await hoja(page).locator("#scr-c0").fill("Encargada");
    await hoja(page).getByRole("button", { name: "Crear contacto" }).click();
    await expect(aviso(page)).toHaveText("Contacto E2E Suc Encargada creado con 1 cargo.");
    const enEspera = page.locator("#sdKpis .pv-kpi").nth(2).locator(".pv-k-v");
    await expect(enEspera).toHaveText("1");

    await page.click("#sdVisit");
    const nv = page.getByRole("dialog", { name: "Nueva visita a Uno Calle 01" });
    await expect(nv).toBeVisible();
    await expect(nv.locator("#nvSuc")).toHaveValue("Uno Calle 01");
    await expect(nv.locator("#nvSuc")).toHaveAttribute("title", "Uno Calle 01");
    await expect(nv.locator(".mot-opt .first")).toBeVisible();
    await expect(nv.locator(".mot-opt:has(.first)")).toContainText(/calibraci/i);
    await expect(nv.locator("#nvContacto")).toHaveAttribute("open", "");
    await expect(nv.locator("#nvResp")).toHaveValue("E2E Suc Encargada");

    await nv.locator("#nvFecha").click();
    const cal = page.getByRole("dialog", { name: "Elegir fecha" });
    await expect(cal).toBeVisible();
    const ayer = new Date(Date.now() - 864e5).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
    const celdaAyer = cal.locator(`[data-dia="${ayer}"]`);
    if (await celdaAyer.count()) await expect(celdaAyer).toBeDisabled();
    else await expect(cal.getByRole("button", { name: "Ver mes anterior" })).toBeDisabled();
    const manana = new Date(Date.now() + 864e5).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
    if (!(await cal.locator(`[data-dia="${manana}"]`).count())) await cal.getByRole("button", { name: "Ver mes siguiente" }).click();
    await cal.locator(`[data-dia="${manana}"]`).click();
    await cal.getByRole("button", { name: "Aplicar" }).click();
    await nv.locator("#nvNecesita").fill("Revisar las antenas de la entrada");
    await nv.getByRole("button", { name: "Programar visita" }).click();
    await expect(nv).toHaveCount(0);
    await expect(enEspera).toHaveText("2");
    await expect(page.locator("#sdHN")).toHaveText("19 en total");
  });
});
