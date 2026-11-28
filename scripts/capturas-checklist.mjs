// Checklist: la demo (panel-operacion.html) y React lado a lado — las 8 pestañas con una fila abierta,
// la barra de cambios, una búsqueda y un error de validación — a 1440, 1100 y 390 px.
// Uso: node scripts/capturas-checklist.mjs [estado…]   (React arriba en el puerto 3200: scripts/demo-local.mjs)
// Guarda en docs/capturas/checklist/. Además revisa desborde horizontal (320–1920 px) y la consola de React.
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DEMO = "C:/Users/EQUIPO/Downloads/panel-operacion.html";
const SALIDA = resolve("docs/capturas/checklist");
mkdirSync(SALIDA, { recursive: true });
const REACT = "http://localhost:3200";

const abrir = async (p, lado) => {
  if (lado === "demo") {
    await p.goto("about:blank");
    await p.goto(pathToFileURL(DEMO).href + "#checklist");
  } else await p.goto(`${REACT}/admin/checklist`);
  await p.locator("#ckTabs button").first().waitFor();
  await p.waitForTimeout(200);
};
const tab = (k) => async (p) => p.click(`#ckt-${k}`);
const abrirFila = async (p) => {
  const b = p.locator('#ckMain [data-act="open"]').first();
  if (await b.count()) await b.click();
};
const ESTADOS = [
  ["req", async (p) => tab("req")(p)],
  ["mot", async (p) => { await tab("mot")(p); await abrirFila(p); }],
  ["tipo", async (p) => { await tab("tipo")(p); await abrirFila(p); }],
  ["trab", async (p) => { await tab("trab")(p); await abrirFila(p); }],
  ["com", async (p) => { await tab("com")(p); await p.locator('#ckMain input[data-f="name"]').first().focus(); }],
  ["ges", async (p) => tab("ges")(p)],
  ["est", async (p) => tab("est")(p)],
  ["car", async (p) => tab("car")(p)],
  ["barra", async (p) => { await tab("mot")(p); const i = p.locator('#ckMain input[data-f="name"]').nth(2); await i.click(); await p.keyboard.type(" 2"); await p.click("#ckt-car"); }],
  ["busqueda", async (p) => p.fill("#ckQ", "placa")],
  ["error", async (p) => { await tab("mot")(p); await p.click('[data-act="new"][data-ref="mot"]'); await p.click("#ckSave"); await p.waitForTimeout(700); }],
];

const navegador = await chromium.launch();
async function entrar(ctx) {
  const pr = await ctx.newPage();
  await pr.goto(`${REACT}/login`);
  await pr.getByLabel("Correo").fill("doble.e2e@example.com");
  await pr.getByLabel("Contraseña", { exact: true }).fill("E2e-Clave-Segura-123");
  await pr.getByRole("button", { name: /Iniciar sesión/ }).click();
  await pr.waitForURL(/\/admin/);
  return pr;
}
const solo = process.argv.slice(2).filter((a) => ESTADOS.some(([n]) => n === a));
const consola = [];
const ruido = (t) => /_vercel\/|status of 404/.test(t);
const ANCHOS = [1440, 1100, 390];
for (const ancho of ANCHOS) {
  const alto = ancho > 600 ? 900 : 844;
  const ctxDemo = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL" });
  const ctxReact = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL", timezoneId: "America/Santiago" });
  const pr = await entrar(ctxReact);
  pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && !ruido(m.text()) && consola.push(`${ancho}px ${m.type()}: ${m.text()}`));
  pr.on("pageerror", (e) => consola.push(`${ancho}px pageerror: ${e.message}`));
  const pd = await ctxDemo.newPage();
  for (const [nombre, hacer] of ESTADOS) {
    if (solo.length && !solo.includes(nombre)) continue;
    for (const [lado, pagina] of [["demo", pd], ["react", pr]]) {
      try {
        await abrir(pagina, lado);
        await hacer(pagina, lado);
        await pagina.waitForTimeout(lado === "demo" ? 300 : 500);
        await pagina.screenshot({ path: `${SALIDA}/${nombre}-${lado}-${ancho}.png`, fullPage: true });
      } catch (e) {
        console.warn(`${lado} ${nombre} ${ancho}: ${String(e.message).split("\n")[0]}`);
      }
    }
  }
  await ctxDemo.close();
  await ctxReact.close();
}

const desbordes = [];
if (!solo.length) {
  for (const ancho of [320, 360, 390, 768, 1024, 1100, 1280, 1440, 1920]) {
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: 900 }, locale: "es-CL", timezoneId: "America/Santiago" });
    const pr = await entrar(ctx);
    pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && !ruido(m.text()) && consola.push(`${ancho}px ${m.type()}: ${m.text()}`));
    for (const [nombre, hacer] of ESTADOS) {
      await abrir(pr, "react");
      await hacer(pr, "react");
      await pr.waitForTimeout(250);
      const d = await pr.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (d > 0) desbordes.push(`${ancho}px ${nombre}: ${d}px`);
    }
    await ctx.close();
  }
}
console.log(desbordes.length ? `Desbordes:\n  ${desbordes.join("\n  ")}` : "Sin desborde de 320 a 1920 px.");
console.log(consola.length ? `Consola de React:\n  ${[...new Set(consola)].join("\n  ")}` : "Consola de React sin advertencias ni errores.");

const p = await navegador.newPage();
for (const [nombre] of ESTADOS) {
  if (solo.length && !solo.includes(nombre)) continue;
  for (const ancho of ANCHOS) {
    const archivo = (lado) => `${SALIDA}/${nombre}-${lado}-${ancho}.png`;
    if (!existsSync(archivo("demo")) || !existsSync(archivo("react"))) continue;
    const img = (lado) => `data:image/png;base64,${readFileSync(archivo(lado)).toString("base64")}`;
    const w = ancho > 600 ? 900 : ancho;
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
