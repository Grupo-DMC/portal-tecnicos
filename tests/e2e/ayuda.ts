import { expect, type Locator, type Page } from "@playwright/test";
import { CLAVE_E2E, CUENTAS } from "./base";

/** Entra por la pantalla de login de verdad (nunca por atajos ni cookies fabricadas). */
export async function iniciarSesion(page: Page, cuenta: keyof typeof CUENTAS, clave = CLAVE_E2E) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(CUENTAS[cuenta].email);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
}

export async function entrarComo(page: Page, cuenta: keyof typeof CUENTAS) {
  await iniciarSesion(page, cuenta);
  // Quien tiene panel y técnico («doble») entra al panel.
  await expect(page).toHaveURL(cuenta === "tecnico" ? /\/tecnico/ : /\/admin/);
}

// Desplegables (SelectBuscable / SelectConAlta): ya no son `<select>`. El campo es un
// `<input role="combobox">` con el mismo id de antes, y su valor es el TEXTO de la
// opción elegida (no el id). La lista sale al tocarlo, en un portal colgado de
// <body>: por eso se busca desde la página y no desde la hoja o el diálogo.

/** Donde está el campo: la página entera, una hoja o un diálogo. */
type Ambito = Page | Locator;

const paginaDe = (ambito: Ambito): Page => ("page" in ambito ? ambito.page() : ambito);

/** Abre el desplegable `campo` (un selector, p. ej. "#nvTec") y devuelve su lista ya visible. */
export async function abrirLista(ambito: Ambito, campo: string): Promise<Locator> {
  const input = ambito.locator(campo);
  await input.click();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  const lista = paginaDe(ambito).locator(`[id="${await input.getAttribute("aria-controls")}"]`);
  await expect(lista).toBeVisible();
  return lista;
}

/**
 * Elige una opción como lo haría una persona: toca el campo y luego la opción.
 * Un texto se compara entero (exacto); una RegExp, por coincidencia. Las
 * deshabilitadas no cuentan, como un `option:not([disabled])`.
 */
export async function elegir(ambito: Ambito, campo: string, opcion: string | RegExp) {
  const lista = await abrirLista(ambito, campo);
  await lista.getByRole("option", { name: opcion, exact: typeof opcion === "string", disabled: false }).click();
  await expect(lista).toBeHidden();
}

/**
 * Las opciones de un desplegable, en orden, con su texto y si están deshabilitadas.
 * Lo abre y lo cierra con Esc (que cierra solo la lista, no la hoja de abajo). En
 * un SelectConAlta incluye al final la opción «Agregar … nuevo».
 */
export async function opcionesDe(ambito: Ambito, campo: string): Promise<{ texto: string; deshabilitada: boolean }[]> {
  const lista = await abrirLista(ambito, campo);
  const opciones = await lista.getByRole("option").evaluateAll((ops) =>
    ops.map((o) => ({ texto: (o.textContent ?? "").replace(/\s+/g, " ").trim(), deshabilitada: o.getAttribute("aria-disabled") === "true" }))
  );
  await paginaDe(ambito).keyboard.press("Escape");
  await expect(ambito.locator(campo)).toHaveAttribute("aria-expanded", "false");
  return opciones;
}

/**
 * El texto de la opción elegida, tal como se ve en el campo cerrado ("" si no hay
 * ninguna). Para comprobarlo con reintentos, mejor `expect(campo).toHaveValue(texto)`.
 */
export async function elegido(ambito: Ambito, campo: string): Promise<string> {
  return ambito.locator(campo).inputValue();
}
