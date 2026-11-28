import { expect, test, type Browser, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import sql from "mssql";
import { BASE_E2E, CLAVE_E2E, configBd } from "./base";
import { T } from "@/lib/db/esquema";

// Mi cuenta y la campanita (panel-operacion.html › section[data-view="cuenta"] y #mNtf).
// Usa su propia cuenta de administrador: aquí se cambia la clave, la foto y se cierran
// sesiones, y nada de eso debe tocar las cuentas de los demás specs.

const CUENTA = "micuenta.e2e@example.com";
const NUEVA = "Otra-Clave-Segura-456";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

async function enBase<R = unknown>(texto: string): Promise<R[]> {
  const pool = await new sql.ConnectionPool({ ...configBd()!, database: BASE_E2E, options: { encrypt: true, trustServerCertificate: true } }).connect();
  try {
    return (await pool.request().batch<R>(texto)).recordset ?? [];
  } finally {
    await pool.close();
  }
}

test.beforeAll(async () => {
  const hash = await bcrypt.hash(CLAVE_E2E, 6);
  await enBase(`
    IF NOT EXISTS (SELECT 1 FROM ${T.usuario} WHERE email = '${CUENTA}')
    BEGIN
      INSERT INTO ${T.usuario} (email, password_hash, nombre) VALUES ('${CUENTA}', N'${hash}', N'Mica Cuenta');
      INSERT INTO ${T.usuario_rol} (usuario_id, rol) SELECT id, 'ADMIN' FROM ${T.usuario} WHERE email = '${CUENTA}';
    END;
    UPDATE ${T.usuario} SET password_hash = N'${hash}', nombre = N'Mica Cuenta', telefono = NULL WHERE email = '${CUENTA}';
    DELETE FROM ${T.usuario_foto} WHERE usuario_id = (SELECT id FROM ${T.usuario} WHERE email = '${CUENTA}');
    DELETE FROM ${T.intento_login} WHERE email = '${CUENTA}';
  `);
});

async function entrar(page: Page, clave = CLAVE_E2E) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(CUENTA);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page).toHaveURL(/\/admin/);
}

async function otroEquipo(browser: Browser, userAgent?: string) {
  const ctx = await browser.newContext(userAgent ? { userAgent } : {});
  const p = await ctx.newPage();
  await entrar(p);
  return { ctx, p };
}

const menu = (page: Page) => page.locator(".side .me");

/** Cierra lo que dejaron abierto las pruebas anteriores: queda solo este equipo. */
async function soloEsteEquipo(page: Page) {
  if (await page.locator("#mcKill").isEnabled()) {
    await page.locator("#mcKill").click();
    await expect(page.locator("#mcSess li")).toHaveCount(1);
  }
}

test.describe("Mi cuenta", () => {
  test.beforeEach(async ({ page }) => {
    await entrar(page);
    await page.goto("/admin/cuenta");
    await expect(page.getByRole("heading", { name: "Mi cuenta", level: 1 })).toBeVisible();
  });

  test("la distribución de la demo: perfil, Datos, Contraseña y sesiones", async ({ page }) => {
    await expect(page.locator(".mc-hero .mc-ava")).toHaveText("MC");
    await expect(page.locator(".mc-hero .pill.prog")).toHaveText("Administrador");
    await expect(page.locator(".mc-facts")).toContainText("Todo el sistema");
    await expect(page.locator(".mc")).toHaveCSS("max-width", "1100px");
    await expect(page.locator(".mc-ava")).toHaveCSS("background-color", "rgb(42, 10, 54)");
    await expect(page.locator(".mc-card .input").first()).toHaveCSS("background-color", "rgb(246, 243, 248)");
    await expect(page.getByText("Tus datos, tu foto y tu contraseña")).toHaveCount(0);
  });

  test("datos: cambios sin guardar, deshacer, errores y el menú al instante", async ({ page }) => {
    const nombre = page.locator("#mcN");
    await nombre.fill("Mica Cuenta Editada");
    await expect(page.locator("#mcDirty")).toHaveText("Tienes cambios sin guardar.");
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(nombre).toHaveValue("Mica Cuenta");
    await expect(page.locator("#mcSave")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Deshacer" })).toBeHidden();

    await page.locator("#mcM").fill("correo-malo@");
    await page.locator("#mcSave").click();
    await expect(page.locator("#mcMMsg")).toHaveText("Ese correo no es válido.");
    await page.locator("#mcM").fill(CUENTA);

    await page.locator("#mcT").fill("2234 5678");
    await page.locator("#mcSave").click();
    await expect(page.locator("#mcTMsg")).toContainText("Escribe los 9 dígitos");
    await page.locator("#mcT").fill("2 2345 6789");

    await nombre.fill("Mica Cuenta Editada");
    await page.locator("#mcSave").click();
    await expect(page.locator("#mcSaved")).toBeVisible();
    await expect(page.getByRole("status")).toContainText("Datos guardados.");
    await expect(menu(page).locator("strong")).toHaveText("Mica Cuenta Editada");
    await expect(page.locator("#mcName")).toHaveText("Mica Cuenta Editada");
    await page.reload();
    await expect(page.locator("#mcT")).toHaveValue("2 2345 6789");
    await page.locator("#mcN").fill("Mica Cuenta");
    await page.locator("#mcSave").click();
    await expect(menu(page).locator("strong")).toHaveText("Mica Cuenta");
  });

  test("foto: PNG al avatar y al menú, 3 MB con error, y quitarla", async ({ page }) => {
    const png = await page.locator(".mc-hero").screenshot({ type: "png" });
    await page.locator("#mcFile2").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
    await expect(page.locator("#mcAva img")).toBeVisible();
    await expect(menu(page).locator(".av img")).toBeVisible();
    await expect(page.getByRole("button", { name: "Quitar foto" })).toBeVisible();

    const grande = Buffer.concat([png, Buffer.alloc(3 * 1024 * 1024)]);
    await page.locator("#mcFile").setInputFiles({ name: "grande.png", mimeType: "image/png", buffer: grande });
    await expect(page.locator("#mcPhotoMsg")).toHaveText("La imagen pesa más de 2 MB. Prueba con una más liviana.");

    await page.getByRole("button", { name: "Quitar foto" }).click();
    await expect(page.locator("#mcAva img")).toHaveCount(0);
    await expect(page.locator("#mcAva")).toHaveText("MC");
    await expect(menu(page).locator(".av img")).toHaveCount(0);
  });

  test("sesiones: cerrar una y «Cerrar en los demás equipos»", async ({ page, browser }) => {
    await soloEsteEquipo(page);
    const iphone = await otroEquipo(browser, IPHONE);
    const pc = await otroEquipo(browser);
    await page.reload();
    const lista = page.locator("#mcSess li");
    await expect(lista).toHaveCount(3);
    await expect(lista.first()).toContainText("Este equipo");
    await expect(lista.first().locator(".pill.ok")).toHaveText("Activa ahora");
    await expect(page.locator("#mcSess")).toContainText("Safari en iOS 18");

    await page.locator("#mcSess li", { hasText: "iPhone" }).getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page.getByRole("status")).toContainText("Sesión cerrada en iPhone.");
    await expect(lista).toHaveCount(2);
    await iphone.p.goto("/admin");
    await expect(iphone.p).toHaveURL(/\/login/);

    await page.locator("#mcKill").click();
    await expect(page.getByRole("status")).toContainText("Sesión cerrada en 1 equipo.");
    await expect(lista).toHaveCount(1);
    await expect(page.locator("#mcKill")).toBeDisabled();
    await pc.p.goto("/admin");
    await expect(pc.p).toHaveURL(/\/login/);
    // Este equipo sigue dentro.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Mi cuenta", level: 1 })).toBeVisible();
    await iphone.ctx.close();
    await pc.ctx.close();
  });

  test("contraseña: reglas una por una, medidor, y al cambiarla quedan solo las sesiones de este equipo", async ({ page, browser }) => {
    await soloEsteEquipo(page);
    const otro = await otroEquipo(browser);
    await page.reload();
    await expect(page.locator("#mcSess li")).toHaveCount(2);

    const regla = (t: string) => page.locator("#mcRules li", { hasText: t });
    const boton = page.locator("#mcPSave");
    await expect(boton).toBeDisabled();
    await page.locator("#mcP0").fill(CLAVE_E2E);
    await page.locator("#mcP1").fill("corta");
    await expect(regla("Al menos 10 caracteres")).not.toHaveClass(/ok/);
    await expect(regla("Distinta de tu correo")).toHaveClass(/ok/);
    await expect(page.locator(".mc-meter")).toHaveAttribute("data-l", "Débil");
    await page.locator("#mcP1").fill("micuenta.e2e-123");
    await expect(regla("Al menos 10 caracteres")).toHaveClass(/ok/);
    await expect(regla("Distinta de tu correo")).not.toHaveClass(/ok/);
    await page.locator("#mcP1").fill(CLAVE_E2E);
    await expect(regla("Distinta de la actual")).not.toHaveClass(/ok/);
    await page.locator("#mcP1").fill(NUEVA);
    await expect(regla("Distinta de la actual")).toHaveClass(/ok/);
    await expect(page.locator(".mc-meter")).toHaveAttribute("data-l", "Fuerte");
    await expect(boton).toBeDisabled();
    await page.locator("#mcP2").fill(NUEVA + "x");
    await expect(regla("Las dos nuevas coinciden")).not.toHaveClass(/ok/);
    await expect(boton).toBeDisabled();
    await page.locator("#mcP2").fill(NUEVA);
    await expect(regla("Las dos nuevas coinciden")).toHaveClass(/ok/);
    await expect(boton).toBeEnabled();
    await page.locator("#mcShow").check();
    await expect(page.locator("#mcP1")).toHaveAttribute("type", "text");

    await boton.click();
    await expect(page.getByRole("status")).toContainText("Contraseña cambiada.");
    await expect(page.locator("#mcSess li")).toHaveCount(1);
    await expect(page.locator("#mcP0")).toHaveValue("");
    await otro.p.goto("/admin");
    await expect(otro.p).toHaveURL(/\/login/);
    await otro.ctx.close();

    // Este equipo sigue dentro y la clave nueva sirve; se deja la de siempre.
    await page.reload();
    await page.locator("#mcP0").fill(NUEVA);
    await page.locator("#mcP1").fill(CLAVE_E2E);
    await page.locator("#mcP2").fill(CLAVE_E2E);
    await page.locator("#mcPSave").click();
    await expect(page.getByRole("status")).toContainText("Contraseña cambiada.");
  });

  test("la contraseña actual equivocada la rechaza el servidor", async ({ page }) => {
    await page.locator("#mcP0").fill("No-Es-La-Clave-99");
    await page.locator("#mcP1").fill(NUEVA);
    await page.locator("#mcP2").fill(NUEVA);
    await page.locator("#mcPSave").click();
    await expect(page.locator("#mcP0Msg")).toHaveText("La contraseña actual no es correcta.");
  });
});

// ── Campanita ────────────────────────────────────────────────────────────────

const campana = (page: Page) => page.locator('button[aria-label^="Notificaciones"]:visible');
const insignia = (page: Page) => campana(page).locator(".ntf-badge");

/** Deja todo leído y siembra lo que ve la campanita: 3 «Avisar», 1 «Mostrar» y 1 propio. */
async function sembrar() {
  await enBase(`
    DECLARE @u bigint = (SELECT id FROM ${T.usuario} WHERE email = '${CUENTA}');
    DELETE FROM ${T.actividad} WHERE texto LIKE N'%V-2026-9000%' OR (tipo = 'cuenta.password' AND detalle = 'tecnico.e2e@example.com');
    DELETE FROM ${T.notificacion_preferencia} WHERE usuario_id = @u;
    DELETE FROM ${T.notificacion_leida} WHERE usuario_id = @u;
    MERGE ${T.notificacion_usuario} AS d USING (SELECT @u AS usuario_id) AS o ON d.usuario_id = o.usuario_id
     WHEN MATCHED THEN UPDATE SET leido_hasta = ISNULL((SELECT MAX(id) FROM ${T.actividad}), 0), ver_propios = 1, sonido = 0
     WHEN NOT MATCHED THEN INSERT (usuario_id, leido_hasta) VALUES (@u, ISNULL((SELECT MAX(id) FROM ${T.actividad}), 0));
    INSERT INTO ${T.actividad} (tipo, actor_nombre, de_tecnico, texto, detalle, enlace, creado_en) VALUES
      ('tecnico.cierre', N'Tecnica Ficticia', 1, N'completó la visita V-2026-90001 y cerró el acta', N'Tienda E2E Centro', N'/admin/visitas', DATEADD(day, -1, SYSDATETIME())),
      ('tecnico.inicio', N'Tecnica Ficticia', 1, N'inició la visita V-2026-90002', N'Tienda E2E Centro', N'/admin/visitas', DATEADD(minute, -30, SYSDATETIME())),
      ('tecnico.pedido', N'Tecnica Ficticia', 1, N'pide permiso para corregir el acta V-2026-90001', NULL, N'/admin/visitas', DATEADD(minute, -20, SYSDATETIME())),
      ('cuenta.password', NULL, 0, N'Se pidió una contraseña nueva', N'tecnico.e2e@example.com', N'/admin/usuarios?vista=contrasenas', DATEADD(minute, -10, SYSDATETIME()));
    INSERT INTO ${T.actividad} (tipo, actor_usuario_id, actor_nombre, texto, enlace) VALUES ('visita.alta', @u, N'Mica Cuenta', N'agendó la visita V-2026-90003', N'/admin/visitas');
  `);
}

test.describe("Campanita", () => {
  test.beforeEach(async ({ page }) => {
    await sembrar();
    await entrar(page);
  });

  test("la insignia cuenta solo lo de «Avisar» sin leer; panel, pestañas, días, tocar y marcar todo", async ({ page }) => {
    await expect(insignia(page)).toHaveText("3");
    await expect(campana(page)).toHaveAttribute("aria-label", "Notificaciones, 3 avisos nuevos");
    await expect(insignia(page)).toHaveCSS("background-color", "rgb(179, 38, 30)");

    await campana(page).click();
    const hoja = page.locator("#mNtf, .sheet.ntf").first();
    await expect(hoja).toBeVisible();
    expect(Math.round((await hoja.boundingBox())!.width)).toBe(440);
    await expect(hoja.locator(".ntf-subl")).toContainText("3 avisos sin leer");
    await expect(hoja.getByRole("tab", { name: /^Todo/ })).toContainText(/\d/);
    await expect(hoja.getByRole("tab", { name: /^Avisos/ })).toContainText("3");
    await expect(hoja.getByRole("tab", { name: "Mis cambios" })).toBeVisible();
    await expect(hoja.locator(".ntf-day")).toHaveText(["Hoy", "Ayer"]);
    await expect(hoja.locator(".ntf-it.unread")).toHaveCount(3);
    await expect(hoja.locator(".ntf-it.unread").first().locator(".ntf-new")).toHaveText("Nuevo");
    await expect(hoja.locator(".ntf-it.c-mine .ntf-ic")).toHaveText("TÚ");
    await expect(hoja.locator(".ntf-it.c-mine")).toContainText("agendaste la visita");

    await hoja.getByRole("tab", { name: /^Avisos/ }).click();
    await expect(hoja.locator(".ntf-it")).toHaveCount(3);
    await hoja.getByRole("tab", { name: "Mis cambios" }).click();
    await expect(hoja.locator(".ntf-it.c-mine", { hasText: "V-2026-90003" })).toHaveCount(1);
    await expect(hoja.locator(".ntf-it:not(.c-mine)")).toHaveCount(0);
    await hoja.getByRole("tab", { name: /^Todo/ }).click();

    // Tocar «pidió una contraseña nueva»: queda leído y abre Usuarios › Contraseñas pedidas.
    await hoja.locator(".ntf-it", { hasText: "pidió una contraseña nueva" }).click();
    await expect(page).toHaveURL(/\/admin\/usuarios\?vista=contrasenas/);
    await expect(page.getByRole("tab", { name: /^Contraseñas pedidas/ })).toHaveAttribute("aria-selected", "true");
    await expect(insignia(page)).toHaveText("2");

    await campana(page).click();
    await page.getByRole("button", { name: "Marcar todo como leído" }).click();
    await expect(insignia(page)).toHaveCount(0);
    await expect(page.locator(".ntf-subl")).toContainText("Estás al día");
    await page.reload();
    await expect(insignia(page)).toHaveCount(0);
  });

  test("«Qué quiero ver»: Ocultar, Avisar en vivo, recomendado y «Mis cambios»", async ({ page }) => {
    await campana(page).click();
    await page.getByRole("button", { name: "Qué quiero ver" }).click();
    const grupo = page.getByRole("radiogroup", { name: "Inicia una visita" });
    await grupo.getByRole("radio", { name: "Ocultar" }).click();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.locator(".ntf-it", { hasText: "V-2026-90002" })).toHaveCount(0);

    // Avisar: lo nuevo de ese tipo suma, sin recargar.
    await page.getByRole("button", { name: "Qué quiero ver" }).click();
    await grupo.getByRole("radio", { name: "Avisar" }).click();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.locator(".ntf-it", { hasText: "V-2026-90002" })).toHaveCount(1);
    await page.getByRole("button", { name: "Marcar todo como leído" }).click();
    await expect(insignia(page)).toHaveCount(0);
    await enBase(
      `INSERT INTO ${T.actividad} (tipo, actor_nombre, de_tecnico, texto, enlace) VALUES ('tecnico.inicio', N'Tecnica Ficticia', 1, N'inició la visita V-2026-90004', N'/admin/visitas')`
    );
    await expect(insignia(page)).toHaveText("1", { timeout: 15_000 });
    await expect(page.locator(".ntf-it", { hasText: "V-2026-90004" })).toBeVisible();

    // Volver a lo recomendado (borrador hasta guardar).
    await page.getByRole("button", { name: "Qué quiero ver" }).click();
    await page.getByRole("button", { name: "Volver a lo recomendado" }).click();
    await expect(grupo.getByRole("radio", { name: "Mostrar" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("status")).toContainText("Volviste a lo recomendado. Falta guardar.");

    // Sin «Mis cambios».
    await page.getByLabel("Mostrar mis propios cambios").uncheck();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Mis cambios" })).toHaveCount(0);
    await expect(page.locator(".ntf-it.c-mine")).toHaveCount(0);
    await expect(insignia(page)).toHaveCount(0);
  });
});

test("Mi cuenta y la campanita no dejan advertencias ni errores en la consola", async ({ page }) => {
  const consola: string[] = [];
  // Vercel Analytics solo existe en Vercel: en local su script no está (ya pasaba antes).
  const ajeno = (t: string) => /_vercel\/|insights|Failed to load resource/.test(t);
  page.on("console", (m) => {
    if ((m.type() === "warning" || m.type() === "error") && !ajeno(m.text() + (m.location().url ?? ""))) consola.push(m.text());
  });
  page.on("pageerror", (e) => consola.push(e.message));
  await entrar(page);
  // Lo de /login queda fuera: ahí el script de Analytics (inexistente en local) cae en la redirección.
  consola.length = 0;
  await page.goto("/admin/cuenta");
  await expect(page.getByLabel("Tu perfil")).toBeVisible();
  await page.locator("#mcN").fill("Mica Cuenta 2");
  await page.getByRole("button", { name: "Deshacer" }).click();
  await campana(page).click();
  await page.getByRole("button", { name: "Qué quiero ver" }).click();
  await page.getByRole("button", { name: "Volver a las notificaciones" }).click();
  await page.keyboard.press("Escape");
  expect(consola).toEqual([]);
});
