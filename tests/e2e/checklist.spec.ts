import { expect, test, type Page } from "@playwright/test";
import sql from "mssql";
import { BASE_E2E, configBd } from "./base";
import { entrarComo, opcionesDe } from "./ayuda";
import { T } from "@/lib/db/esquema";

// Checklist (panel-operacion.html › section[data-view="checklist"]): las 8 pestañas, el celular «Así lo ve
// el técnico», crear y ordenar, grupos de subtrabajos, validación y guardado (PUT /api/checklist), lo que
// usan Nueva visita y Problemas, Descartar, la plantilla, la búsqueda y el botón «Ver como el técnico».
// Lo creado lleva el prefijo «E2E CK» y se desactiva al final.

async function enBase(texto: string) {
  const pool = await new sql.ConnectionPool({ ...configBd()!, database: BASE_E2E, options: { encrypt: true, trustServerCertificate: true } }).connect();
  try {
    await pool.request().batch(texto);
  } finally {
    await pool.close();
  }
}

test.afterAll(async () => {
  await enBase(`
    UPDATE ${T.catalogo_motivo} SET activo = 0 WHERE nombre LIKE N'E2E CK%';
    UPDATE ${T.catalogo_trabajo} SET activo = 0 WHERE nombre LIKE N'E2E CK%';
    UPDATE ${T.catalogo_interno} SET activo = 0 WHERE nombre LIKE N'E2E CK%';
    UPDATE ${T.catalogo_cargo} SET activo = 0 WHERE nombre LIKE N'E2E CK%';
    UPDATE ${T.catalogo_problema_gestion} SET activo = 0 WHERE nombre IN (N'Cotizar');
    UPDATE ${T.catalogo_problema_estado} SET activo = 0 WHERE nombre LIKE N'E2E CK%';
    UPDATE ${T.catalogo_seccion} SET activo = 0 WHERE nombre LIKE N'E2E CK%';
    UPDATE ${T.acta_seccion_config} SET obligatoria = 0;
    DELETE FROM ${T.checklist_plantilla};`);
});

const tab = (page: Page, nombre: string) => page.getByRole("tab", { name: new RegExp(`^${nombre}`) });
const fila = (page: Page, nombre: string) => page.locator("#ckMain .ck-row").filter({ has: page.locator(`input[data-f="name"][value="${nombre}"]`) });
const nombreEnfocado = (page: Page) => page.locator('#ckMain input[data-f="name"]:focus');
const celular = (page: Page) => page.locator("#ckSide");

test("Checklist: igual a la demo, se edita, valida, guarda y lo usa el resto del panel", async ({ page }) => {
  test.setTimeout(240_000);
  const avisos: string[] = [];
  page.on("console", (m) => (m.type() === "warning" || m.type() === "error") && !/_vercel\/|status of 404|MIME type/.test(m.text()) && avisos.push(m.text()));
  page.on("pageerror", (e) => avisos.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await entrarComo(page, "admin");
  await page.goto("/admin/checklist");

  await test.step("8 pestañas con sus nombres y contadores; se navegan con flechas", async () => {
    await expect(page.getByRole("tab")).toHaveCount(8);
    const nombres = (await page.getByRole("tab").allInnerTexts()).map((t) => t.replace(/\s*\d+\s*$/, "").trim());
    expect(nombres).toEqual([
      "Secciones del acta",
      "Motivos y trabajos",
      "Tipos de problema",
      "Todos los trabajos",
      "Comentario interno",
      "Gestión de problemas",
      "Estados del problema",
      "Cargos del responsable",
    ]);
    await expect(tab(page, "Secciones del acta").locator(".n")).toHaveText("3");
    await expect(tab(page, "Motivos y trabajos").locator(".n")).toHaveText("2");
    await expect(tab(page, "Motivos y trabajos")).toHaveAttribute("aria-selected", "true");
    await tab(page, "Motivos y trabajos").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Tipos de problema")).toHaveAttribute("aria-selected", "true");
    await expect(tab(page, "Tipos de problema")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "Secciones del acta")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#ckSave")).toHaveText("Sin cambios");
    await expect(page.locator("#ckSave")).toBeDisabled();
    await expect(page.locator("#ckSub")).toHaveText(/entradas guardadas en 8 listas\./);
  });

  await test.step("Secciones del acta: las 3 opcionales cambian el celular y el punto de cambios", async () => {
    const pasos = celular(page).locator(".ck-pstep");
    await expect(pasos).toHaveCount(6);
    await expect(page.locator(".ck-req .lock")).toHaveCount(3);
    for (const [i, nombre] of [[2, "problemas"], [3, "interno"], [4, "fotos"]] as const) {
      await expect(pasos.nth(i).locator("em")).toHaveText("Opcional");
      await page.locator(`label.switch:has(input[data-ref="${nombre}"])`).click();
      await expect(pasos.nth(i).locator("em")).toHaveText("Obligatoria");
    }
    await expect(tab(page, "Secciones del acta").locator(".n")).toHaveText("6");
    await expect(tab(page, "Secciones del acta").locator(".dot")).toBeVisible();
    await expect(page.locator("#ckBar")).toContainText("Cambios sin guardar en 1 lista");
    for (const nombre of ["problemas", "interno", "fotos"]) await page.locator(`label.switch:has(input[data-ref="${nombre}"])`).click();
    await expect(pasos.nth(2).locator("em")).toHaveText("Opcional");
    await expect(page.locator(".ck-req li").nth(2)).toContainText("Opcional.");
    await expect(tab(page, "Secciones del acta").locator(".dot")).toHaveCount(0);
    await expect(page.locator("#ckBar")).toHaveCount(0);
  });

  await test.step("Motivos: sección y motivo nuevos con el foco en el nombre, y el celular en vivo", async () => {
    await tab(page, "Motivos y trabajos").click();
    await page.getByRole("button", { name: "Nueva sección" }).click();
    await expect(page.locator(".ck-sh input:focus")).toHaveCount(1);
    await page.keyboard.type("E2E CK Sección");
    await expect(page.locator(".ck-sec:not(.ghost)").last()).toContainText("Esta sección está vacía.");
    await page.getByRole("button", { name: "Nuevo motivo" }).click();
    await expect(nombreEnfocado(page)).toHaveCount(1);
    await page.keyboard.type("E2E CK Motivo");
    await expect(celular(page).locator(".ck-pchip")).toHaveText("E2E CK Motivo");
    await expect(celular(page)).toContainText("Motivo «E2E CK Motivo»");
    await expect(fila(page, "E2E CK Motivo")).toContainText("Código al guardar");
    await expect(fila(page, "E2E CK Motivo")).toContainText("Todavía no tiene trabajos.");
    await expect(tab(page, "Motivos y trabajos").locator(".dot")).toBeVisible();
  });

  const motivo = () => fila(page, "E2E CK Motivo").first();
  await test.step("Trabajos del motivo: copiar, crear, quitar («Quedó sin motivo…») y agregar con el teclado", async () => {
    await motivo().getByRole("combobox", { name: "Copiar los trabajos de otro motivo" }).click();
    await page.getByRole("option", { name: "Visita preventiva (1)" }).click();
    await expect(motivo().locator(".ck-list .ck-row")).toHaveCount(1);
    await motivo().getByRole("button", { name: "Crear trabajo nuevo" }).click();
    await expect(nombreEnfocado(page)).toHaveCount(1);
    await page.keyboard.type("E2E CK Trabajo");
    await expect(celular(page).locator(".ck-pc h5").last()).toHaveText("E2E CK Trabajo");
    await motivo().getByRole("button", { name: "Quitar E2E CK Trabajo de E2E CK Motivo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Quedó sin motivo" })).toBeVisible();
    const cb = motivo().locator("input[data-cb]");
    await expect(cb).toBeFocused();
    await cb.fill("E2E CK Tra");
    await expect(motivo().locator(".ck-sug li[data-tid]")).toHaveCount(1);
    await expect(motivo().locator(".ck-sug li[data-tid]")).toContainText("sin motivo");
    await cb.press("ArrowDown");
    await cb.press("Enter");
    await expect(motivo().locator(".ck-list .ck-row")).toHaveCount(2);
    // Y se vuelve a quitar para verlo en «Sin motivo».
    await motivo().getByRole("button", { name: "Quitar E2E CK Trabajo de E2E CK Motivo" }).click();
    await tab(page, "Todos los trabajos").click();
    await page.locator('[data-act="orph"][data-ref="1"]').click();
    await expect(fila(page, "E2E CK Trabajo")).toContainText("Sin motivo: el técnico no lo ve");
    await page.locator('[data-act="orph"][data-ref="0"]').click();
    // Vuelve al motivo con el chip.
    await fila(page, "E2E CK Trabajo").getByRole("button", { name: /Ver subtrabajos/ }).click();
    await fila(page, "E2E CK Trabajo").locator(".ck-chip", { hasText: "E2E CK Motivo" }).click();
    await expect(fila(page, "E2E CK Trabajo")).toContainText("en 1 motivo");
  });

  await test.step("Grupos: agregar, Cantidad (− 0 + en el celular), clonar y quitar", async () => {
    const t = fila(page, "E2E CK Trabajo");
    await t.locator('input[data-f="gname"]').fill("E2E CK Grupo");
    await t.locator(".ck-add input").fill("Uno");
    await t.locator(".ck-add input").press("Enter");
    await expect(t.locator(".ck-it")).toHaveCount(1);
    await t.locator(".ck-it").getByRole("button", { name: "Marcar" }).click();
    await expect(celular(page).locator(".ck-stp")).toHaveCount(0);
    await t.locator(".ck-it").getByRole("button", { name: "Cantidad" }).click();
    await expect(celular(page).getByRole("button", { name: "Más Uno" })).toBeVisible();
    await celular(page).getByRole("button", { name: "Más Uno" }).click();
    await expect(celular(page).locator("output")).toHaveText("1");
    await t.getByRole("button", { name: "Clonar Uno" }).click();
    await expect(t.locator('.ck-it input[data-f="iname"]').nth(1)).toHaveValue("Uno (copia)");
    await t.getByRole("button", { name: "Quitar Uno (copia)" }).click();
    await expect(t.locator(".ck-it")).toHaveCount(1);
  });

  await test.step("Tipos: sin subdetalles dice «texto libre» y el celular pregunta «¿Qué encontraste?»", async () => {
    await tab(page, "Tipos de problema").click();
    await expect(fila(page, "Otro")).toContainText("texto libre");
    await fila(page, "Otro").getByRole("button", { name: /Ver subdetalles/ }).click();
    await expect(celular(page)).toContainText("¿Qué encontraste?");
    await expect(celular(page).locator(".ck-pchip:not(.off)")).toContainText("Otro");
  });

  await test.step("Estados: Abierto y Resuelto fijos; uno nuevo entra antes de Resuelto; se mueve con el teclado", async () => {
    await tab(page, "Estados del problema").click();
    const filas = page.locator("#ckMain .ck-row");
    await expect(filas.first().locator(".ck-grip")).toBeDisabled();
    await expect(filas.last().locator(".ck-grip")).toBeDisabled();
    await expect(filas.first().getByRole("button", { name: "Este estado no se puede quitar" })).toBeDisabled();
    await expect(filas.first()).toContainText("Con este nace todo problema");
    await expect(filas.last()).toContainText("Cierra el problema");
    const n = await filas.count();
    await page.getByRole("button", { name: "Nuevo estado" }).click();
    await page.keyboard.type("E2E CK Estado");
    await expect(filas).toHaveCount(n + 1);
    await expect(filas.nth(n - 1).locator('input[data-f="name"]')).toHaveValue("E2E CK Estado");
    await expect(filas.last()).toContainText("Cierra el problema");
    // Con el teclado: sube una fila, pero nunca por encima de Abierto.
    const grip = filas.nth(n - 1).locator(".ck-grip");
    await grip.focus();
    await page.keyboard.press("ArrowUp");
    await expect(filas.nth(n - 2).locator('input[data-f="name"]')).toHaveValue("E2E CK Estado");
    await expect(filas.nth(n - 2).locator(".ck-grip")).toBeFocused();
    await expect(celular(page).locator(".ck-flow")).toContainText("E2E CK Estado");
    await expect(celular(page).locator(".ck-flow span.z")).toHaveCount(1);
  });

  await test.step("Gestión: los chips sugeridos agregan pasos", async () => {
    await tab(page, "Gestión de problemas").click();
    await page.locator('#ckMain [data-act="sug"]', { hasText: "Cotizar" }).click();
    await expect(fila(page, "Cotizar")).toHaveCount(1);
    await expect(page.locator('#ckMain [data-act="sug"]', { hasText: "Cotizar" })).toHaveCount(0);
    await expect(celular(page)).toContainText("de 1 hecho");
  });

  await test.step("Cargos: arrastrar con el mouse y borrar con doble confirmación", async () => {
    await tab(page, "Cargos del responsable").click();
    for (const nombre of ["E2E CK Cargo A", "E2E CK Cargo B"]) {
      await page.getByRole("button", { name: "Nuevo cargo" }).click();
      await page.keyboard.type(nombre);
    }
    const nombres = () => page.locator('#ckMain .ck-row input[data-f="name"]').evaluateAll((l) => l.map((x) => (x as HTMLInputElement).value));
    const a = fila(page, "E2E CK Cargo A");
    const gripB = fila(page, "E2E CK Cargo B").locator(".ck-grip");
    const caja = (await a.boundingBox())!;
    const g = (await gripB.boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, caja.y + 4, { steps: 8 });
    await page.mouse.up();
    const orden = await nombres();
    expect(orden.indexOf("E2E CK Cargo B")).toBeLessThan(orden.indexOf("E2E CK Cargo A"));
    await expect(celular(page)).toContainText("E2E CK Cargo B");
    await fila(page, "E2E CK Cargo A").getByRole("button", { name: "Borrar E2E CK Cargo A" }).click();
    await expect(fila(page, "E2E CK Cargo A").getByRole("button", { name: "¿Borrar?" })).toBeVisible();
    await fila(page, "E2E CK Cargo A").getByRole("button", { name: "¿Borrar?" }).click();
    await expect(fila(page, "E2E CK Cargo A")).toHaveCount(0);
  });

  await test.step("Guardar: nombre vacío y repetido dan error, saltan a la fila y la marcan en rojo", async () => {
    await tab(page, "Comentario interno").click();
    const primero = "E2E CK Base";
    await page.getByRole("button", { name: "Nuevo ítem" }).click();
    await page.keyboard.type(primero);
    await page.getByRole("button", { name: "Nuevo ítem" }).click();
    await tab(page, "Motivos y trabajos").click();
    await page.locator("#ckSave").click();
    await expect(tab(page, "Comentario interno")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("status").filter({ hasText: "Hay una entrada sin nombre" })).toBeVisible();
    const nuevo = page.locator('#ckMain .ck-row input[data-f="name"]').last();
    await expect(nuevo).toHaveAttribute("aria-invalid", "true");
    await expect(nuevo).toBeFocused();
    await nuevo.fill(primero);
    await expect(nuevo).not.toHaveAttribute("aria-invalid", /.*/);
    await page.locator("#ckSave").click();
    await expect(page.getByRole("status").filter({ hasText: `«${primero}» está repetido en Comentario interno` })).toBeVisible();
    await expect(nuevo).toHaveAttribute("aria-invalid", "true");
    await nuevo.fill("E2E CK Ítem");
    await page.locator("#ckSave").click();
    await expect(page.locator("#ckSave")).toHaveText("Sin cambios");
    await expect(page.getByRole("status").filter({ hasText: "Checklist guardado" })).toBeVisible();
    await expect(fila(page, "E2E CK Ítem").locator(".ck-code")).toHaveText("E2E_CK_ITEM");
    await expect(page.locator("#ckBar")).toHaveCount(0);
    await expect(page.locator(".ck-tabs .dot")).toHaveCount(0);
  });

  await test.step("Lo guardado vuelve al recargar, con sus códigos", async () => {
    await page.reload();
    await expect(fila(page, "E2E CK Motivo").locator(".ck-code")).toHaveText("E2E_CK_MOTIVO");
    await expect(page.locator('.ck-sh input[value="E2E CK Sección"]')).toHaveCount(1);
    await tab(page, "Todos los trabajos").click();
    await fila(page, "E2E CK Trabajo").getByRole("button", { name: /Ver subtrabajos/ }).click();
    await expect(fila(page, "E2E CK Trabajo").locator('input[data-f="gname"]')).toHaveValue("E2E CK Grupo");
    await expect(fila(page, "E2E CK Trabajo").locator(".ck-it [aria-pressed=true]")).toHaveText("Cantidad");
  });

  await test.step("Búsqueda: lleva al subtrabajo, lo abre y lo marca", async () => {
    await tab(page, "Secciones del acta").click();
    await page.fill("#ckQ", "uno");
    await expect(page.locator(".ck-ph h2")).toContainText("para «uno»");
    const res = page.locator(".ck-res button", { hasText: "Subtrabajo de E2E CK Trabajo" });
    await expect(res.locator("mark")).toHaveText("Uno");
    await res.click();
    await expect(tab(page, "Todos los trabajos")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('.ck-it.flash, .ck-it input[value="Uno"]:focus')).not.toHaveCount(0);
    await expect(page.locator('.ck-it input[value="Uno"]')).toBeFocused();
  });

  await test.step("Descartar pide confirmación en el mismo botón", async () => {
    await tab(page, "Comentario interno").click();
    await fila(page, "E2E CK Ítem").locator('input[data-f="name"]').fill("E2E CK Ítem cambiado");
    const descartar = page.locator('#ckBar [data-act="discard"]');
    await descartar.click();
    await expect(descartar).toHaveText("¿Descartar todo?");
    await descartar.click();
    await expect(page.locator("#ckBar")).toHaveCount(0);
    await expect(fila(page, "E2E CK Ítem")).toHaveCount(1);
  });

  await test.step("Plantilla: fijar y reiniciar", async () => {
    const tpl = page.locator(".ck-tpl");
    await tpl.getByRole("button", { name: "Fijar como mi plantilla" }).click();
    await expect(tpl).toContainText(/Fijada el \d{1,2} \w+ \d{4}\./);
    await expect(tpl.getByRole("button", { name: "Reiniciar a mi plantilla" })).toBeDisabled();
    await fila(page, "E2E CK Ítem").locator('input[data-f="name"]').fill("E2E CK Ítem 2");
    await expect(tpl.getByRole("button", { name: "Fijar como mi plantilla" })).toBeDisabled();
    await tpl.getByRole("button", { name: "Reiniciar a mi plantilla" }).click();
    await expect(fila(page, "E2E CK Ítem")).toHaveCount(1);
    await expect(page.locator("#ckBar")).toHaveCount(0);
  });

  await test.step("Nueva visita y Problemas usan lo guardado", async () => {
    await page.goto("/admin/visitas");
    await page.getByRole("button", { name: "Nueva visita" }).first().click();
    await expect(page.locator("#nvMot")).toContainText("E2E CK Motivo");
    await page.goto("/admin/problemas");
    await page.getByRole("button", { name: /^Filtros/ }).click();
    expect((await opcionesDe(page, "#fp-estado")).map((o) => o.texto)).toContain("E2E CK Estado");
  });

  await test.step("A 1100 px el celular se muestra con «Ver como el técnico»", async () => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto("/admin/checklist");
    await expect(page.locator("#ckSide")).toBeHidden();
    await page.getByRole("button", { name: "Ver como el técnico" }).click();
    await expect(page.locator("#ckSide")).toBeVisible();
    await expect(page.getByRole("button", { name: "Ocultar vista previa" })).toBeVisible();
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(desborde).toBe(0);
  });

  expect(avisos).toEqual([]);
});
