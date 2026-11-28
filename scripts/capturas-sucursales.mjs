// Sucursales: la demo (panel-operacion.html) y React lado a lado —la lista con cada indicador, con el panel de
// filtros, con chips y en la página 2; Nueva sucursal sin mall y con mall, Editar sucursal; Alta masiva con 3
// filas (una con error); la ficha completa con y sin contactos; el historial por año; y Agendar visita— a 1440
// y 390 px. Uso: node scripts/capturas-sucursales.mjs [ruta-a-la-demo] [estado…]
// React tiene que estar arriba en el puerto 3200 (scripts/demo-local.mjs), con la base de volumen.
// Guarda en docs/capturas/sucursales/. Además revisa desborde horizontal (320–1920 px) y la consola de React.
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const arg0 = process.argv[2];
const DEMO = arg0 && existsSync(arg0) ? arg0 : "C:/Users/EQUIPO/Downloads/panel-operacion.html";
const SALIDA = resolve("docs/capturas/sucursales");
mkdirSync(SALIDA, { recursive: true });
const REACT = "http://localhost:3200";

const listaDemo = async (p) => {
  await p.goto("about:blank");
  await p.goto(pathToFileURL(DEMO).href + "#sucursales");
  await p.locator("#suRows tr").first().waitFor();
  await p.waitForTimeout(250);
};
const listaReact = async (p) => {
  await p.goto(`${REACT}/admin/sucursales`);
  await p.locator("#suRows tr").first().waitFor();
};
const kpi = (n) => async (p) => p.locator("#suKpis .cl-k").nth(n).click();
const fila = (p, n = 0) => p.locator("#suRows tr").nth(n);
/** Abre la ficha de la fila n de la lista (n = 0: con visitas; la demo y React se ordenan igual). */
const ficha = (n) => async (p, l) => {
  await fila(p, n).locator("td").nth(1).click();
  await p.locator("#sdTitle").waitFor();
  await p.waitForTimeout(l === "demo" ? 300 : 600);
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
const conFiltros = async (p, l) => {
  await p.click("#suFiltersBtn");
  await p.selectOption("#sfCliente", { index: 1 });
  await p.selectOption("#sfMall", l === "demo" ? "__calle" : "calle");
  await p.selectOption("#sfRegion", "Metropolitana");
  await p.locator("#suFilters").getByRole("button", { name: "Ver resultados" }).click();
};
/** Alta masiva con 3: dos listas y una con el nombre repetido. */
const masiva = async (p) => {
  await p.click("#suMassBtn");
  await p.locator("#sm-n0").waitFor();
  await p.fill("#sm-n0", "Tienda Norte");
  await p.fill("#sm-d0", "Av. Norte 100");
  await p.fill("#sm-o0", "Santiago");
  await p.click("#smAdd");
  await p.fill("#sm-n1", "Tienda Sur");
  await p.fill("#sm-d1", "Av. Sur 200");
  await p.fill("#sm-o1", "Maipú");
  await p.click("#smAdd");
  await p.fill("#sm-n2", "tienda norte");
  await p.fill("#sm-d2", "Av. Norte 300");
  await p.fill("#sm-o2", "Santiago");
  await p.waitForTimeout(200);
};
/** [nombre, captura: "entera" | "vista" | selector, { demo, react }] */
const ESTADOS = [
  ["lista", "entera", ambos(async () => {})],
  ["kpi-activas", "vista", ambos(kpi(0))],
  ["kpi-plan", "vista", ambos(kpi(1))],
  ["kpi-garantia", "vista", ambos(kpi(2))],
  ["kpi-remotas", "vista", ambos(kpi(3))],
  ["filtros", "vista", ambos(async (p) => p.click("#suFiltersBtn"))],
  ["chips", "vista", ambos(conFiltros)],
  ["pagina2", "vista", ambos(async (p) => p.locator("#suPager").getByRole("button", { name: "Página siguiente" }).click())],
  ["vacia", "vista", ambos(async (p) => p.fill("#suQ", "zzzz"))],
  ["nueva-sin-mall", "vista", ambos(async (p) => { await p.click("#suNewBtn"); await p.locator("#scSubmit").click(); })],
  ["nueva-con-mall", "vista", ambos(async (p) => { await p.click("#suNewBtn"); await p.selectOption("#scMall", { index: 1 }); })],
  ["editar", "vista", ambos(async (p) => { await fila(p).locator("[data-suedit]").click(); await p.waitForTimeout(200); })],
  ["masiva", "vista", ambos(masiva)],
  ["masiva-error", "vista", ambos(async (p) => { await masiva(p); await p.click("#smSubmit"); })],
  ["ficha", "entera", ambos(ficha(0))],
  ["ficha-otra", "entera", ambos(ficha(3))],
  ["hist-anio", "#sdHT", ambos(async (p, l) => {
    await ficha(0)(p, l);
    const n = await p.locator("#sdAnio option").count();
    await p.selectOption("#sdAnio", { index: n > 2 ? 2 : 1 });
    await p.waitForTimeout(l === "demo" ? 200 : 700);
  })],
  ["contacto", "vista", ambos(async (p, l) => { await ficha(0)(p, l); await p.click("#sdAddCon"); await p.waitForTimeout(200); })],
  ["agendar", "vista", ambos(async (p, l) => { await ficha(0)(p, l); await p.click("#sdVisit"); await p.waitForTimeout(400); })],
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
        await pagina.waitForTimeout(lado === "demo" ? 350 : 500);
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
      const r = await pr.evaluate(() => {
        const fuera = (sel) => {
          const e = document.querySelector(sel);
          return e ? e.scrollWidth - e.clientWidth : 0;
        };
        // La dirección no debe ensanchar la fila: la columna Ubicación corta con elipsis.
        const dir = [...document.querySelectorAll(".su-dir")].some((d) => d.getBoundingClientRect().right > document.documentElement.clientWidth + 1);
        return { pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth, barra: fuera(".v-bar"), filtros: fuera("#suFilters"), dir };
      });
      if (r.pagina > 0) desbordes.push(`${ancho}px ${que}: ${r.pagina}px`);
      if (r.barra > 0) desbordes.push(`${ancho}px ${que} (barra): ${r.barra}px`);
      if (r.filtros > 0) desbordes.push(`${ancho}px ${que} (panel de filtros): ${r.filtros}px`);
      if (r.dir && ancho < 760) desbordes.push(`${ancho}px ${que}: la dirección se sale de la pantalla`);
    };
    await listaReact(pr); await medir("lista");
    await pr.click("#suFiltersBtn"); await medir("panel de filtros");
    await listaReact(pr); await conFiltros(pr, "react"); await medir("chips");
    await listaReact(pr); await pr.click("#suNewBtn"); await pr.waitForTimeout(300); await medir("nueva sucursal");
    await listaReact(pr); await masiva(pr); await medir("alta masiva");
    await listaReact(pr); await ficha(0)(pr, "react"); await medir("ficha");
    await pr.click("#sdAddCon"); await pr.waitForTimeout(300); await medir("contacto");
    await pr.keyboard.press("Escape");
    await pr.click("#sdVisit"); await pr.waitForTimeout(400); await medir("agendar visita");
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
