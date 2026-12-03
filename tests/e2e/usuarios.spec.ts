import { expect, test, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import sql from "mssql";
import { BASE_E2E, CLAVE_E2E, CUENTAS, configBd } from "./base";
import { entrarComo } from "./ayuda";
import { T } from "@/lib/db/esquema";

// Usuarios (panel-operacion.html › section[data-view="usuarios"]): las cuatro
// pestañas, los paneles de cuenta, técnico, rol y contraseña temporal, y las
// reglas que la demo pide. Lo que se crea acá lleva nombres propios para no
// tocar las cuentas que usan los demás specs.

const TEMPORAL = "temporal.e2e@example.com";
const SIN_CUENTA = { email: "sincuenta.e2e@example.com", rut: "12.345.678-5" };
const ROL_BORRABLE = "Rol E2E Borrable";

async function enBase(texto: string) {
  const pool = await new sql.ConnectionPool({ ...configBd()!, database: BASE_E2E, options: { encrypt: true, trustServerCertificate: true } }).connect();
  try {
    await pool.request().batch(texto);
  } finally {
    await pool.close();
  }
}

test.beforeAll(async () => {
  const hash = await bcrypt.hash(CLAVE_E2E, 6);
  await enBase(`
    IF NOT EXISTS (SELECT 1 FROM ${T.usuario} WHERE email = '${TEMPORAL}')
    BEGIN
      INSERT INTO ${T.usuario} (email, password_hash, rol_id) SELECT '${TEMPORAL}', N'${hash}', id FROM ${T.rol} WHERE nombre = N'Coordinador';
      INSERT INTO ${T.usuario_rol} (usuario_id, rol) SELECT id, 'COORDINADOR' FROM ${T.usuario} WHERE email = '${TEMPORAL}';
    END;
    DELETE FROM ${T.solicitud_password} WHERE email IN ('${TEMPORAL}', 'cerrada.e2e@example.com');
    INSERT INTO ${T.solicitud_password} (email, usuario_id, mensaje, estado, creado_en)
      SELECT email, id, N'No me acuerdo, me pide cambiarla', 'PENDIENTE', DATEADD(minute, -35, SYSDATETIME()) FROM ${T.usuario} WHERE email = '${TEMPORAL}';
    INSERT INTO ${T.solicitud_password} (email, estado, atendido_en, creado_en)
      VALUES ('cerrada.e2e@example.com', 'DESCARTADA', DATEADD(day, -2, SYSDATETIME()), DATEADD(day, -2, SYSDATETIME()));
    IF NOT EXISTS (SELECT 1 FROM ${T.tecnico} WHERE email = '${SIN_CUENTA.email}')
      INSERT INTO ${T.tecnico} (rut, nombres, apellido_paterno, email) VALUES ('${SIN_CUENTA.rut}', N'Sinco', N'Cuenta', '${SIN_CUENTA.email}');
    IF NOT EXISTS (SELECT 1 FROM ${T.rol} WHERE nombre = N'${ROL_BORRABLE}')
    BEGIN
      INSERT INTO ${T.rol} (nombre, descripcion, es_sistema) VALUES (N'${ROL_BORRABLE}', N'Sin cuentas', 0);
      INSERT INTO ${T.rol_permiso} (rol_id, permiso) SELECT id, 'panel.ver' FROM ${T.rol} WHERE nombre = N'${ROL_BORRABLE}';
    END;
  `);
});

async function abrir(page: Page, vista?: string) {
  await entrarComo(page, "admin");
  await page.goto(`/admin/usuarios${vista ? `?vista=${vista}` : ""}`);
  await expect(page.getByRole("heading", { name: "Usuarios", level: 1 })).toBeVisible();
}

const pestana = (page: Page, nombre: string) => page.getByRole("tab", { name: new RegExp(`^${nombre}`) });
const hoja = (page: Page) => page.locator("#mUsr");

test.describe("Usuarios", () => {
  test("el aviso rojo se ve en todas las pestañas y «Atender» lleva a Contraseñas pedidas", async ({ page }) => {
    await abrir(page);
    const aviso = page.locator("#usAlert");
    await expect(aviso).toContainText("contraseña pedida espera respuesta");
    await expect(aviso).toContainText(TEMPORAL);
    await expect(page.locator("#usSub")).toHaveText(/\d+ cuentas? activas?, \d+ técnicos? activos? y \d+ roles?\./);
    await pestana(page, "Técnicos").click();
    await expect(aviso).toBeVisible();
    await expect(pestana(page, "Contraseñas pedidas").locator(".num")).toHaveClass(/hot/);
    await aviso.getByRole("button", { name: "Atender" }).click();
    await expect(pestana(page, "Contraseñas pedidas")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".us-req li.pendiente")).toContainText(TEMPORAL);
  });

  test("cuenta nueva: correo repetido, «Solo celular» sin técnico, «Generar» e Inactiva sin motivo", async ({ page }) => {
    await abrir(page);
    await expect(page.getByRole("button", { name: "Nuevo usuario" })).toBeVisible();
    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    await expect(hoja(page).getByRole("heading", { name: "Nuevo usuario" })).toBeVisible();
    await expect(hoja(page)).toContainText("Las contraseñas se guardan cifradas: no se pueden consultar, solo reemplazar.");

    // «Generar» llena una contraseña segura y la deja a la vista.
    await page.locator("#uaGen").click();
    await expect(page.locator("#uaPass")).toHaveAttribute("type", "text");
    expect((await page.locator("#uaPass").inputValue()).length).toBe(12);

    // Correo repetido.
    await page.locator("#uaMail").fill(CUENTAS.admin.email);
    await page.locator("#uaSubmit").click();
    await expect(page.locator("#uaMailMsg")).toHaveText("Ya hay una cuenta con ese correo.");

    // Sin panel: «También es técnico» queda marcado y bloqueado, y el técnico es obligatorio.
    await page.locator("#uaMail").fill("celular.e2e@example.com");
    await page.locator("#uaRole").click();
    await page.getByRole("option", { name: "Sin panel: solo técnico (celular)" }).click();
    await expect(page.locator("#uaTec")).toBeChecked();
    await expect(page.locator("#uaTec")).toBeDisabled();
    await expect(page.locator("#uaTecSel")).toBeVisible();
    await page.locator("#uaSubmit").click();
    await expect(page.locator("#uaTecMsg")).toHaveText("Elige qué técnico es.");

    // Inactiva pide el motivo.
    await page.locator("#uaRole").click();
    await page.getByRole("option", { name: "Coordinador" }).click();
    await expect(page.locator("#uaRoleHint")).toHaveText("Agenda, corrige y reprograma visitas, y mantiene los maestros.");
    await page.locator("#uaTec").uncheck();
    await hoja(page).locator("label", { has: page.locator('input[name="uaEst"][value="inactivo"]') }).click();
    await expect(page.locator("#uaWhy")).toBeVisible();
    await page.locator("#uaSubmit").click();
    await expect(page.locator("#uaWhyMsg")).toHaveText("Anota por qué se desactiva, para que otros lo sepan.");
    await page.keyboard.press("Escape");
    await expect(hoja(page)).toHaveCount(0);
  });

  test("en tu propia cuenta no puedes cambiarte el rol ni desactivarte", async ({ page }) => {
    await abrir(page);
    const fila = page.locator("tr", { has: page.getByText(CUENTAS.admin.email, { exact: true }) });
    await expect(fila.locator(".us-me")).toHaveText("Tú");
    await fila.getByRole("button", { name: `Editar ${CUENTAS.admin.email}` }).click();
    await expect(hoja(page).getByRole("heading", { name: "Editar usuario" })).toBeVisible();
    await expect(page.locator("#uaRole")).toBeDisabled();
    await expect(page.locator('input[name="uaEst"][value="inactivo"]')).toBeDisabled();
    await expect(page.locator("#uaRoleHint")).toHaveText("Es tu propia cuenta: no puedes quitarte el rol ni desactivarte.");
    await expect(page.locator("#uaPassHint")).toHaveText("Déjala vacía para no cambiarla. Si pones una, la persona tendrá que cambiarla al entrar.");
  });

  test("técnicos: RUT enmascarado, «Mostrar RUT completos», «Sin teléfono» y RUT repetido", async ({ page }) => {
    await abrir(page, "tecnicos");
    const tarjeta = page.locator("article.us-tc", { hasText: "Tecnica Ficticia" });
    await expect(tarjeta).toContainText("RUT 11.111.***-1");
    await expect(tarjeta).toContainText("Sin teléfono");
    await expect(tarjeta).not.toContainText("+56 9");
    await page.locator("#usRut").check();
    await expect(tarjeta).toContainText("RUT 11.111.111-1");

    await page.getByRole("button", { name: "Nuevo técnico" }).click();
    const modal = page.locator("#mTec");
    await expect(modal.getByRole("heading", { name: "Nuevo técnico" })).toBeVisible();
    await page.locator("#tcNom").fill("Repetido");
    await page.locator("#tcAp1").fill("Prueba");
    await page.locator("#tcRut").fill("11111111-1");
    await page.locator("#tcMail").fill("repetido.e2e@example.com");
    await page.locator("#tcTel").fill("9 1234 5678");
    await page.locator("#tcSubmit").click();
    await expect(page.locator("#tcRutMsg")).toHaveText("Ya hay un técnico con ese RUT.");
  });

  test("«Crearle una cuenta» abre el panel con el correo y «Sin panel» vinculado al técnico", async ({ page }) => {
    await abrir(page, "tecnicos");
    const tarjeta = page.locator("article.us-tc", { hasText: "Sinco Cuenta" });
    await expect(tarjeta).toContainText("Sin cuenta: no puede entrar");
    await tarjeta.getByRole("button", { name: "Crearle una cuenta" }).click();
    await expect(page.locator("#uaMail")).toHaveValue(SIN_CUENTA.email);
    // El selector muestra el texto elegido: sin panel es «Sin panel: solo técnico (celular)».
    await expect(page.locator("#uaRole")).toHaveValue("Sin panel: solo técnico (celular)");
    await expect(page.locator("#uaTec")).toBeChecked();
    await expect(page.locator("#uaTecSel")).toHaveValue(/Sinco Cuenta/);
  });

  test("«Dar contraseña temporal»: se ve una vez, se copia y la solicitud se cierra; «Ver también las cerradas»", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await abrir(page, "contrasenas");
    const fila = page.locator(".us-req li", { hasText: TEMPORAL });
    await expect(fila.locator("q")).toHaveText("No me acuerdo, me pide cambiarla");
    await expect(fila).toContainText("Pedida hace 35 min");
    await expect(page.locator(".us-req")).not.toContainText("cerrada.e2e@example.com");

    await fila.getByRole("button", { name: "Dar contraseña temporal" }).click();
    const modal = page.locator("#mTmp");
    await expect(modal.getByRole("heading", { name: "Contraseña temporal" })).toBeVisible();
    await expect(modal).toContainText(`Para ${TEMPORAL}.`);
    const clave = (await page.locator("#tmpPass").textContent())!.trim();
    expect(clave).toMatch(/^.{12}$/);
    await page.locator("#tmpCopy").click();
    await expect(page.getByRole("status").filter({ hasText: "Copiada." })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(clave);
    await modal.getByRole("button", { name: "Listo" }).click();
    await expect(modal).toHaveCount(0);
    // Se mostró una sola vez: ya no está en la página.
    await expect(page.getByText(clave)).toHaveCount(0);
    await expect(page.locator(".us-req li.pendiente", { hasText: TEMPORAL })).toHaveCount(0);

    await page.getByRole("button", { name: "Ver también las cerradas" }).click();
    await expect(page.locator(".us-req li", { hasText: TEMPORAL })).toContainText("Atendida");
    await expect(page.locator(".us-req li", { hasText: "cerrada.e2e@example.com" })).toContainText("Descartada");
    await expect(page.getByRole("button", { name: "Ver solo las pendientes" })).toBeVisible();
  });

  test("roles: Administrador no se edita; borrar un rol en uso se bloquea y uno sin uso pide doble confirmación", async ({ page }) => {
    await abrir(page, "roles");
    const admin = page.locator(".us-roles-l li", { hasText: "Administrador" });
    await expect(admin).toContainText("Todos");
    await expect(admin).toContainText("No se edita");
    await expect(page.locator(".us-mob")).toContainText("Permisos del celular");
    await expect(page.locator(".us-mob")).toContainText("4 de 4");

    const coord = page.locator(".us-roles-l li", { hasText: "Coordinador" });
    await coord.getByRole("button", { name: "Eliminar el rol Coordinador" }).click();
    await expect(page.getByRole("status").filter({ hasText: /No se puede eliminar Coordinador: \d+ cuentas? lo usan?/ })).toBeVisible();

    const borrable = page.locator(".us-roles-l li", { hasText: ROL_BORRABLE });
    const boton = borrable.getByRole("button", { name: `Eliminar el rol ${ROL_BORRABLE}` });
    await boton.click();
    await expect(boton).toHaveClass(/sure/);
    await expect(page.getByRole("status").filter({ hasText: `Presiona de nuevo para eliminar el rol ${ROL_BORRABLE}.` })).toBeVisible();
    await boton.click();
    await expect(page.getByRole("status").filter({ hasText: `Rol ${ROL_BORRABLE} eliminado.` })).toBeVisible();
    await expect(page.locator(".us-roles-l li", { hasText: ROL_BORRABLE })).toHaveCount(0);
  });

  test("editor de rol: marcar una acción marca «Ver», quitar «Ver» limpia el módulo y el total es 36", async ({ page }) => {
    await abrir(page, "roles");
    await expect(page.locator(".us-roles-l li", { hasText: "Coordinador" }).locator(".us-rbar small")).toHaveText(/\d+ de 36/);
    await page.getByRole("button", { name: "Nuevo rol" }).click();
    const editor = page.locator("#mRol");
    await expect(page.locator("#rlCount")).toHaveText("1 de 36 permisos");
    const visitas = editor.locator("section.rl-mod", { has: page.locator("b", { hasText: /^Visitas$/ }) });
    await visitas.getByText("Corregir visitas", { exact: true }).click();
    await expect(visitas.locator('input[data-rlp="visitas.ver"]')).toBeChecked();
    await expect(page.locator("#rlCount")).toHaveText("3 de 36 permisos");
    await visitas.getByText("Ver visitas y actas", { exact: true }).click();
    await expect(visitas.locator("input:checked")).toHaveCount(0);
    await expect(page.locator("#rlCount")).toHaveText("1 de 36 permisos");
    await visitas.getByRole("button", { name: "Marcar todo" }).click();
    await expect(visitas.locator("input:checked")).toHaveCount(10);
    await expect(editor).not.toContainText("Contactos");
    await expect(editor).not.toContainText("Reagendas");
    await expect(editor.locator("section.rl-mod", { hasText: "Problemas" })).toContainText("Marcar el checklist de gestión");
  });

  test("sin desborde de 320 a 1920 px en las cuatro pestañas", async ({ page }) => {
    await abrir(page);
    for (const ancho of [320, 390, 760, 1024, 1440, 1920]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      for (const nombre of ["Cuentas", "Técnicos", "Contraseñas pedidas", "Roles y permisos"]) {
        await pestana(page, nombre).click();
        const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(sobra, `${nombre} a ${ancho}px`).toBeLessThanOrEqual(0);
      }
    }
  });
});
