// Usuarios: la demo (panel-operacion.html) y React lado a lado —las 4 pestañas con el aviso
// rojo, «Nuevo usuario», «Editar usuario» (normal y «Solo celular»), «Nuevo técnico», el editor
// de rol y la contraseña temporal— a 1440 y 390 px.
// Uso: node scripts/capturas-usuarios.mjs [ruta-a-la-demo]
// React tiene que estar arriba en el puerto 3200 (scripts/demo-local.mjs), con la base de volumen.
// La contraseña temporal se da de verdad en la base local de comparación: va al final.
// Guarda en docs/capturas/usuarios/<estado>-{demo,react}-<ancho>.png y lado-<estado>-<ancho>.png.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DEMO = process.argv[2] ?? "C:/Users/EQUIPO/Downloads/panel-operacion.html";
const SALIDA = resolve("docs/capturas/usuarios");
mkdirSync(SALIDA, { recursive: true });
const REACT = "http://localhost:3200";

/** Pestañas: página entera. Diálogos: lo que se ve. */
const ESTADOS = [
  ["cuentas", true, { demo: (p) => tabDemo(p, "cuentas"), react: (p) => tabReact(p, "cuentas") }],
  ["tecnicos", true, { demo: (p) => tabDemo(p, "tecnicos"), react: (p) => tabReact(p, "tecnicos") }],
  ["contrasenas", true, { demo: (p) => tabDemo(p, "pass"), react: (p) => tabReact(p, "contrasenas") }],
  ["roles", true, { demo: (p) => tabDemo(p, "roles"), react: (p) => tabReact(p, "roles") }],
  ["nuevo-usuario", false, { demo: async (p) => { await tabDemo(p, "cuentas"); await p.click("#usNewBtn"); }, react: async (p) => { await tabReact(p, "cuentas"); await p.click("#usNewBtn"); } }],
  ["editar-usuario", false, { demo: async (p) => { await tabDemo(p, "cuentas"); await p.click('[data-uaedit="u2"]'); }, react: async (p) => { await tabReact(p, "cuentas"); await p.getByRole("button", { name: "Editar secretaria@example.com" }).click(); } }],
  ["editar-celular", false, { demo: async (p) => { await tabDemo(p, "cuentas"); await p.click('[data-uaedit="u7"]'); }, react: async (p) => { await tabReact(p, "cuentas"); await p.getByRole("button", { name: "Editar mzambrano@example.com" }).click(); } }],
  ["errores-usuario", false, { demo: async (p) => { await tabDemo(p, "cuentas"); await p.click("#usNewBtn"); await errores(p); }, react: async (p) => { await tabReact(p, "cuentas"); await p.click("#usNewBtn"); await errores(p); } }],
  ["nuevo-tecnico", false, { demo: async (p) => { await tabDemo(p, "tecnicos"); await p.click("#usNewBtn"); }, react: async (p) => { await tabReact(p, "tecnicos"); await p.click("#usNewBtn"); } }],
  ["editor-rol", false, { demo: async (p) => { await tabDemo(p, "roles"); await p.click('[data-rledit="coord"]'); }, react: async (p) => { await tabReact(p, "roles"); await p.locator(".us-roles-l li", { hasText: "Coordinador" }).getByRole("button", { name: "Editar" }).click(); } }],
  ["permisos-celular", false, { demo: async (p) => { await tabDemo(p, "roles"); await p.click('[data-rledit="__mov"]'); }, react: async (p) => { await tabReact(p, "roles"); await p.locator(".us-mob").getByRole("button", { name: "Editar" }).click(); } }],
  ["clave-temporal", false, { demo: async (p) => { await tabDemo(p, "pass"); await p.click("[data-rqgo]"); }, react: async (p) => { await tabReact(p, "contrasenas"); await p.getByRole("button", { name: "Dar contraseña temporal" }).first().click(); await p.locator("#mTmp").waitFor(); } }],
];

/** Sin correo, «Sin panel», Inactiva y enviar: todos los errores a la vez. */
async function errores(p) {
  await p.locator("#uaRole").selectOption({ index: 0 });
  await p.locator('label:has(input[name="uaEst"][value="inactivo"])').click();
  await p.click("#uaSubmit");
  await p.waitForTimeout(200);
}

async function tabDemo(p, tab) {
  await p.goto("about:blank");
  await p.goto(pathToFileURL(DEMO).href + "#usuarios");
  await p.waitForTimeout(300);
  await p.click(`#usTabs [data-ustab="${tab}"]`);
  await p.waitForTimeout(200);
}
async function tabReact(p, tab) {
  await p.goto(`${REACT}/admin/usuarios?vista=${tab}`);
  await p.locator("#usTabs").waitFor();
  await p.waitForTimeout(300);
}

const navegador = await chromium.launch();
for (const ancho of [1440, 390]) {
  const alto = ancho > 600 ? 900 : 844;
  const ctxDemo = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL" });
  const ctxReact = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL", timezoneId: "America/Santiago" });
  const pr = await ctxReact.newPage();
  const consola = [];
  pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && consola.push(`${m.type()}: ${m.text()}`));
  await pr.goto(`${REACT}/login`);
  await pr.getByLabel("Correo").fill("doble.e2e@example.com");
  await pr.getByLabel("Contraseña", { exact: true }).fill("E2e-Clave-Segura-123");
  await pr.getByRole("button", { name: /Iniciar sesión/ }).click();
  await pr.waitForURL(/\/admin/);
  const pd = await ctxDemo.newPage();
  for (const [nombre, entera, hacer] of ESTADOS) {
    await hacer.demo(pd);
    await pd.waitForTimeout(350);
    await pd.screenshot({ path: `${SALIDA}/${nombre}-demo-${ancho}.png`, fullPage: entera });
    await hacer.react(pr);
    await pr.waitForTimeout(450);
    await pr.screenshot({ path: `${SALIDA}/${nombre}-react-${ancho}.png`, fullPage: entera });
  }
  if (consola.length) console.log(`Consola de React a ${ancho}px:\n  ${consola.join("\n  ")}`);
  await ctxDemo.close();
  await ctxReact.close();
}

// Lado a lado.
const p = await navegador.newPage();
for (const [nombre] of ESTADOS) {
  for (const ancho of [1440, 390]) {
    const img = (lado) => `data:image/png;base64,${readFileSync(`${SALIDA}/${nombre}-${lado}-${ancho}.png`).toString("base64")}`;
    const w = ancho > 600 ? 1000 : ancho;
    await p.setViewportSize({ width: w * 2 + 48, height: 600 });
    await p.setContent(`<body style="margin:0;padding:8px;display:flex;gap:16px;align-items:flex-start;background:#222;font:14px sans-serif;color:#fff">
      ${["demo", "react"].map((l) => `<figure style="margin:0;width:${w}px"><figcaption style="padding:6px 0">${l} · ${nombre} · ${ancho}px</figcaption>
        <img src="${img(l)}" style="display:block;width:${w}px"></figure>`).join("")}
    </body>`);
    await p.waitForTimeout(150);
    await p.screenshot({ path: `${SALIDA}/lado-${nombre}-${ancho}.png`, fullPage: true });
  }
}
await navegador.close();
console.log("Capturas en", SALIDA);
