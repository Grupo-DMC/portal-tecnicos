// Malls: la demo (panel-operacion.html) y React lado a lado —la lista con cada indicador, con región y en la
// página 2; Nuevo y Editar mall con la confirmación al desactivar; las tiendas del mall en los dos modos y con
// cambios pendientes; Nueva sucursal desde un mall; la ficha completa y el historial filtrado por cliente—
// a 1440 y 390 px. Uso: node scripts/capturas-malls.mjs [ruta-a-la-demo] [estado…]
// React tiene que estar arriba en el puerto 3200 (scripts/demo-local.mjs), con la base de volumen.
// Guarda en docs/capturas/malls/. Además revisa desborde horizontal (320–1920 px) y la consola de React.
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const arg0 = process.argv[2];
const DEMO = arg0 && existsSync(arg0) ? arg0 : "C:/Users/EQUIPO/Downloads/panel-operacion.html";
const SALIDA = resolve("docs/capturas/malls");
mkdirSync(SALIDA, { recursive: true });
const REACT = "http://localhost:3200";

const listaDemo = async (p) => {
  await p.goto("about:blank");
  await p.goto(pathToFileURL(DEMO).href + "#malls");
  await p.locator("#maRows tr").first().waitFor();
  await p.waitForTimeout(250);
};
const listaReact = async (p) => {
  await p.goto(`${REACT}/admin/malls`);
  await p.locator("#maRows tr").first().waitFor();
};
const kpi = (n) => async (p) => p.locator("#maKpis .cl-k").nth(n).click();
const primeraFila = (p) => p.locator("#maRows tr").first();
const fichaDemo = async (p) => {
  await listaDemo(p);
  await primeraFila(p).locator("td").nth(1).click();
  await p.locator("#mdTitle").waitFor();
  await p.waitForTimeout(300);
};
const fichaReact = async (p) => {
  await listaReact(p);
  await primeraFila(p).locator("td").nth(1).click();
  await p.locator("#mdTitle").waitFor();
  await p.waitForTimeout(500);
};
const tiendas = async (p) => {
  await primeraFila(p).locator("[data-mat]").click();
  await p.locator("#mtTitle").waitFor();
  await p.waitForTimeout(300);
};
const pendientes = async (p) => {
  const v = await p.locator('#mtAdd option:not([disabled]):not([value=""])').first().getAttribute("value");
  if (v) await p.selectOption("#mtAdd", v);
  await p.locator("#mtList li:not(.new) button").first().click();
  await p.waitForTimeout(200);
};
const ambos = (f) => ({
  demo: async (p) => {
    await listaDemo(p);
    await f(p, "demo");
  },
  react: async (p) => {
    await listaReact(p);
    await f(p, "react");
  },
});

/** [nombre, captura: "entera" | "vista" | selector, { demo, react }] */
const ESTADOS = [
  ["lista", "entera", ambos(async () => {})],
  ["kpi-activos", "entera", ambos(kpi(0))],
  ["kpi-con", "entera", ambos(kpi(1))],
  ["kpi-sin", "entera", ambos(kpi(2))],
  ["kpi-fuera", "entera", ambos(kpi(3))],
  ["region", "entera", ambos(async (p, l) => p.selectOption("#maReg", l === "demo" ? "Valparaíso" : "Valparaíso"))],
  ["pagina2", "entera", ambos(async (p) => p.locator("#maPager").getByRole("button", { name: "Página siguiente" }).click())],
  ["vacia", "vista", ambos(async (p) => p.fill("#maQ", "zzzz"))],
  ["nuevo-mall", "vista", ambos(async (p) => { await p.click("#maNewBtn"); await p.click("#mfSubmit"); })],
  ["editar-mall", "vista", ambos(async (p) => { await primeraFila(p).locator("[data-maedit]").click(); await p.waitForTimeout(200); })],
  ["desactivar", "vista", ambos(async (p, l) => {
    await primeraFila(p).locator("[data-maedit]").click();
    await p.check('input[name="mfEst"][value="inactivo"]', { force: true });
    if (l === "react") await p.fill("#mfWhy", "Cerró el centro comercial");
    await p.click("#mfSubmit");
  })],
  ["tiendas-cliente", "vista", ambos(tiendas)],
  ["tiendas-palabra", "vista", ambos(async (p) => { await tiendas(p); await p.check("#mtByWord", { force: true }); await p.fill("#mtWord", "ma"); })],
  ["tiendas-pendientes", "vista", ambos(async (p) => { await tiendas(p); await pendientes(p); })],
  ["sucursal-desde-mall", "vista", ambos(async (p) => { await tiendas(p); await p.click("#mtNew"); await p.locator("#mSucT").waitFor(); await p.waitForTimeout(300); })],
  ["ficha", "entera", { demo: fichaDemo, react: fichaReact }],
  ["hist-cliente", "#mdHT", {
    demo: async (p) => { await fichaDemo(p); await p.locator(".ma-cli [data-mdcli]").first().click(); await p.waitForTimeout(300); },
    react: async (p) => { await fichaReact(p); await p.locator(".ma-cli [data-mdcli]").first().click(); await p.waitForTimeout(900); },
  }],
];

async function sacar(p, captura, archivo) {
  if (captura === "entera" || captura === "vista") return p.screenshot({ path: archivo, fullPage: captura === "entera" });
  const card = p.locator(captura).locator("xpath=ancestor::section[contains(@class,'pv-card')][1]");
  await card.scrollIntoViewIfNeeded();
  return card.screenshot({ path: archivo });
}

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
// Vercel Analytics y Speed Insights solo existen desplegados en Vercel: en local dan 404 y no cuentan.
// Los 404 se revisan por la respuesta, que sí trae la ruta.
const ruido = (t) => /_vercel\/|status of 404/.test(t);
const vigilar404 = (pr, ancho) => pr.on("response", (r) => r.status() === 404 && !r.url().includes("/_vercel/") && consola.push(`${ancho}px 404: ${r.url()}`));
for (const ancho of [1440, 390]) {
  const alto = ancho > 600 ? 900 : 844;
  const ctxDemo = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL" });
  const ctxReact = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL", timezoneId: "America/Santiago" });
  const pr = await entrar(ctxReact);
  vigilar404(pr, ancho);
  pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && !ruido(m.text()) && consola.push(`${ancho}px ${m.type()}: ${m.text()}`));
  pr.on("pageerror", (e) => consola.push(`${ancho}px pageerror: ${e.message}`));
  const pd = await ctxDemo.newPage();
  for (const [nombre, captura, hacer] of ESTADOS) {
    if (solo.length && !solo.includes(nombre)) continue;
    for (const [lado, pagina] of [["demo", pd], ["react", pr]]) {
      try {
        await hacer[lado](pagina);
        await pagina.waitForTimeout(lado === "demo" ? 350 : 450);
        await sacar(pagina, captura, `${SALIDA}/${nombre}-${lado}-${ancho}.png`);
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
  for (const ancho of [320, 360, 390, 768, 1024, 1280, 1440, 1920]) {
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: 900 }, locale: "es-CL", timezoneId: "America/Santiago" });
    const pr = await entrar(ctx);
    vigilar404(pr, ancho);
    pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && !ruido(m.text()) && consola.push(`${ancho}px ${m.type()}: ${m.text()}`));
    const medir = async (que) => {
      const w = await pr.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const barra = await pr.evaluate(() => {
        const b = document.querySelector(".v-bar");
        return b ? b.scrollWidth - b.clientWidth : 0;
      });
      if (w > 0) desbordes.push(`${ancho}px ${que}: ${w}px`);
      if (barra > 0) desbordes.push(`${ancho}px ${que} (barra de filtros): ${barra}px`);
    };
    await listaReact(pr); await medir("lista");
    await pr.selectOption("#maReg", "Valparaíso"); await medir("lista con región");
    await listaReact(pr); await tiendas(pr); await medir("tiendas del mall");
    await pr.click("#mtNew"); await pr.waitForTimeout(300); await medir("nueva sucursal");
    await fichaReact(pr); await medir("ficha");
    await pr.click("#mdEdit"); await pr.waitForTimeout(300); await medir("editar mall");
    await ctx.close();
  }
}
console.log(desbordes.length ? `Desbordes:\n  ${desbordes.join("\n  ")}` : "Sin desborde de 320 a 1920 px.");
console.log(consola.length ? `Consola de React:\n  ${[...new Set(consola)].join("\n  ")}` : "Consola de React sin advertencias ni errores.");

const p = await navegador.newPage();
for (const [nombre] of ESTADOS) {
  if (solo.length && !solo.includes(nombre)) continue;
  for (const ancho of [1440, 390]) {
    const archivo = (lado) => `${SALIDA}/${nombre}-${lado}-${ancho}.png`;
    if (!existsSync(archivo("demo")) || !existsSync(archivo("react"))) continue;
    const img = (lado) => `data:image/png;base64,${readFileSync(archivo(lado)).toString("base64")}`;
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
