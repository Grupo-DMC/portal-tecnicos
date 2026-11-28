// Mi cuenta y la campanita: la demo (panel-operacion.html) y React lado a lado, a 1440, 980 y 390 px.
// Mi cuenta: sin foto, con foto, con cambios sin guardar y con la contraseña a medio llenar.
// Campanita: Todo, Avisos, Mis cambios y «Qué quiero ver».
// Uso: node scripts/capturas-cuenta.mjs [--salida docs/capturas/cuenta/antes] [--demo ruta]
// React tiene que estar arriba en el puerto 3200 (scripts/demo-local.mjs), con la base de comparación.
// Guarda <estado>-{demo,react}-<ancho>.png y lado-<estado>-<ancho>.png.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const DEMO = arg("--demo", "C:/Users/EQUIPO/Downloads/panel-operacion.html");
const SALIDA = resolve(arg("--salida", "docs/capturas/cuenta"));
const REACT = "http://localhost:3200";
const ANCHOS = (arg("--anchos", "1440,980,390")).split(",").map(Number);
mkdirSync(SALIDA, { recursive: true });

let PNG = null; // una foto de prueba (PNG), hecha con una captura de un degradado

async function fotoPrueba(navegador) {
  if (PNG) return PNG;
  const p = await navegador.newPage({ viewport: { width: 400, height: 300 } });
  await p.setContent(`<body style="margin:0"><div style="width:400px;height:300px;background:linear-gradient(135deg,#6A1F7E,#E2A13B)"><div style="position:absolute;left:150px;top:90px;width:100px;height:120px;border-radius:50%;background:#FFF2DA"></div></div></body>`);
  PNG = await p.screenshot({ type: "png" });
  await p.close();
  return PNG;
}

const demoCuenta = async (p) => { await p.goto("about:blank"); await p.goto(pathToFileURL(DEMO).href + "#mi-cuenta"); await p.waitForTimeout(350); };
const reactCuenta = async (p) => { await p.goto(`${REACT}/admin/cuenta`); await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(400); };
async function subirFoto(p, demo) {
  const input = demo ? p.locator("#mcFile2") : p.locator('input[type="file"]').last();
  await input.setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
  await p.waitForTimeout(900);
}
async function quitarFoto(p) {
  const b = p.getByRole("button", { name: /^Quitar( foto)?$/ });
  if (await b.count()) { await b.first().click(); await p.waitForTimeout(800); }
}
async function cambios(p) {
  const n = (await p.locator("#mcN").count()) ? p.locator("#mcN") : p.getByLabel("Nombre", { exact: true });
  await n.fill((await n.inputValue()) + " Prueba");
  await p.waitForTimeout(150);
}
async function claveMedia(p) {
  const ids = (await p.locator("#mcP0").count()) > 0;
  await (ids ? p.locator("#mcP0") : p.getByLabel("Contraseña actual", { exact: true }).first()).fill("Clave-vieja-1");
  await (ids ? p.locator("#mcP1") : p.getByLabel("Contraseña nueva", { exact: true })).fill("Nueva-clave");
  await p.waitForTimeout(150);
}
const campana = (p) => p.locator('button[aria-label^="Notificaciones"]:visible').first();
async function demoNtf(p, tab) {
  await p.goto("about:blank"); await p.goto(pathToFileURL(DEMO).href + "#panel"); await p.waitForTimeout(300);
  await campana(p).click(); await p.waitForTimeout(300);
  if (tab === "cfg") await p.click("#ntCfgBtn");
  else if (tab !== "todo") await p.click(`[data-ntab="${tab}"]`);
  await p.waitForTimeout(250);
}
async function reactNtf(p, tab) {
  await p.goto(`${REACT}/admin`); await p.waitForTimeout(600);
  await campana(p).click(); await p.locator(".sheet.ntf").waitFor(); await p.waitForTimeout(900);
  if (tab === "cfg") await p.getByRole("button", { name: "Qué quiero ver" }).click();
  else if (tab !== "todo") await p.locator(`[data-ntab="${tab === "mine" ? "mias" : tab}"]`).click();
  await p.waitForTimeout(300);
}

// [nombre, página entera, { demo, react }]
const ESTADOS = [
  ["cuenta-sin-foto", true, { demo: demoCuenta, react: async (p) => { await reactCuenta(p); await quitarFoto(p); await reactCuenta(p); } }],
  ["cuenta-con-foto", true, { demo: async (p) => { await demoCuenta(p); await subirFoto(p, true); }, react: async (p) => { await reactCuenta(p); await subirFoto(p, false); await reactCuenta(p); } }],
  ["cuenta-cambios", true, { demo: async (p) => { await demoCuenta(p); await cambios(p); }, react: async (p) => { await reactCuenta(p); await quitarFoto(p); await reactCuenta(p); await cambios(p); } }],
  ["cuenta-clave", true, { demo: async (p) => { await demoCuenta(p); await claveMedia(p); }, react: async (p) => { await reactCuenta(p); await claveMedia(p); } }],
  ["ntf-todo", false, { demo: (p) => demoNtf(p, "todo"), react: (p) => reactNtf(p, "todo") }],
  ["ntf-avisos", false, { demo: (p) => demoNtf(p, "avisos"), react: (p) => reactNtf(p, "avisos") }],
  ["ntf-mias", false, { demo: (p) => demoNtf(p, "mine"), react: (p) => reactNtf(p, "mine") }],
  ["ntf-ajustes", false, { demo: (p) => demoNtf(p, "cfg"), react: (p) => reactNtf(p, "cfg") }],
];

const navegador = await chromium.launch();
await fotoPrueba(navegador);
for (const ancho of ANCHOS) {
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
    try {
      await hacer.demo(pd);
      await pd.screenshot({ path: `${SALIDA}/${nombre}-demo-${ancho}.png`, fullPage: entera });
    } catch (e) { console.log(`demo ${nombre} ${ancho}: ${e.message.split("\n")[0]}`); }
    try {
      await hacer.react(pr);
      await pr.screenshot({ path: `${SALIDA}/${nombre}-react-${ancho}.png`, fullPage: entera });
    } catch (e) { console.log(`react ${nombre} ${ancho}: ${e.message.split("\n")[0]}`); }
  }
  // Deja la cuenta sin foto para la próxima pasada.
  await reactCuenta(pr).then(() => quitarFoto(pr)).catch(() => {});
  if (consola.length) console.log(`Consola de React a ${ancho}px:\n  ${[...new Set(consola)].join("\n  ")}`);
  await ctxDemo.close();
  await ctxReact.close();
}

const p = await navegador.newPage();
for (const [nombre] of ESTADOS) {
  for (const ancho of ANCHOS) {
    let img;
    try { img = (lado) => `data:image/png;base64,${readFileSync(`${SALIDA}/${nombre}-${lado}-${ancho}.png`).toString("base64")}`; img("demo"); img("react"); } catch { continue; }
    const w = ancho > 1000 ? 1000 : ancho;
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
