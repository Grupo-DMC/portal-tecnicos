// Clientes: la demo (panel-operacion.html) y React lado a lado —la lista en cada pestaña y con
// búsqueda, la ficha completa, las tiendas desplegadas, el historial filtrado por estado y en la
// página 2, y los tres formularios con errores— a 1440 y 390 px.
// Uso: node scripts/capturas-clientes.mjs [ruta-a-la-demo]
// React tiene que estar arriba en el puerto 3200 (scripts/demo-local.mjs), con la base de volumen.
// Guarda en docs/capturas/clientes/<estado>-{demo,react}-<ancho>.png y lado-<estado>-<ancho>.png.
// Además revisa desborde horizontal (320–1920 px) y la consola de React.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DEMO = process.argv[2] ?? "C:/Users/EQUIPO/Downloads/panel-operacion.html";
const SALIDA = resolve("docs/capturas/clientes");
mkdirSync(SALIDA, { recursive: true });
const REACT = "http://localhost:3200";

const listaDemo = async (p, tab) => {
  await p.goto("about:blank");
  await p.goto(pathToFileURL(DEMO).href + "#clientes");
  await p.waitForTimeout(300);
  if (tab) await p.click(`#clTabs [data-cltab="${tab}"]`);
};
const listaReact = async (p, tab) => {
  await p.goto(`${REACT}/admin/clientes`);
  await p.locator("#clTabs").waitFor();
  if (tab) await p.locator("#clTabs [role=tab]", { hasText: tab }).click();
};
// La ficha del cliente con más locales: la primera fila de la lista en los dos.
const fichaDemo = async (p) => {
  await listaDemo(p);
  await p.locator("#clRows tr").first().locator(".cl-mono").click();
  await p.locator("#cdTitle").waitFor();
  await p.waitForTimeout(300);
};
const fichaReact = async (p) => {
  await listaReact(p);
  await p.locator("#clRows tr").first().locator(".cl-mono").click();
  await p.locator("#cdTitle").waitFor();
  await p.waitForTimeout(300);
};
const segundoChip = async (p) => {
  await p.locator(".cd-e").nth(1).click();
  await p.waitForTimeout(700);
};

/** [nombre, captura: "entera" | "vista" | selector, { demo, react }] */
const ESTADOS = [
  ["lista-activos", "entera", { demo: (p) => listaDemo(p), react: (p) => listaReact(p) }],
  ["lista-plan", "entera", { demo: (p) => listaDemo(p, "plan"), react: (p) => listaReact(p, "En plan") }],
  ["lista-sinloc", "entera", { demo: (p) => listaDemo(p, "sinloc"), react: (p) => listaReact(p, "Sin locales") }],
  ["lista-inactivos", "entera", { demo: (p) => listaDemo(p, "inactivos"), react: (p) => listaReact(p, "Inactivos") }],
  ["lista-todos", "entera", { demo: (p) => listaDemo(p, "todos"), react: (p) => listaReact(p, "Todos") }],
  ["lista-busqueda", "entera", {
    demo: async (p) => { await listaDemo(p); await p.fill("#clQ", "ma"); },
    react: async (p) => { await listaReact(p); await p.fill("#clQ", "ma"); },
  }],
  ["lista-vacia", "vista", {
    demo: async (p) => { await listaDemo(p); await p.fill("#clQ", "zzzz"); },
    react: async (p) => { await listaReact(p); await p.fill("#clQ", "zzzz"); },
  }],
  ["ficha", "entera", { demo: fichaDemo, react: fichaReact }],
  ["tiendas", "#cdTT", {
    demo: async (p) => { await fichaDemo(p); await p.click("#cdMoreT"); },
    react: async (p) => { await fichaReact(p); await p.click("#cdMoreT"); },
  }],
  ["hist-estado", "#cdHT", {
    demo: async (p) => { await fichaDemo(p); await segundoChip(p); },
    react: async (p) => { await fichaReact(p); await segundoChip(p); },
  }],
  ["hist-pagina2", "#cdHT", {
    demo: async (p) => { await fichaDemo(p); await p.click('[data-cdpg="1"]'); },
    react: async (p) => { await fichaReact(p); await p.locator("#cdHPager").getByRole("button", { name: "Página siguiente" }).click(); await p.waitForTimeout(700); },
  }],
  ["form-cliente", "vista", {
    demo: async (p) => { await listaDemo(p); await p.click("#clNewBtn"); await p.click("#cfSubmit"); },
    react: async (p) => { await listaReact(p); await p.click("#clNewBtn"); await p.click("#cfSubmit"); },
  }],
  ["form-cliente-rut", "vista", {
    demo: async (p) => { await listaDemo(p); await p.click("#clNewBtn"); await p.fill("#cfRazon", "Empresa"); await p.fill("#cfRut", "76.123.456-0"); await p.fill("#cfGar", "doce"); await p.click("#cfSubmit"); },
    react: async (p) => { await listaReact(p); await p.click("#clNewBtn"); await p.fill("#cfRazon", "Empresa"); await p.fill("#cfRut", "76.123.456-0"); await p.fill("#cfGar", "doce"); await p.click("#cfSubmit"); },
  }],
  ["form-marca", "vista", {
    demo: async (p) => { await fichaDemo(p); await p.click('[data-mk="new"]'); await p.click("#mkSubmit"); },
    react: async (p) => { await fichaReact(p); await p.click('[data-mk="new"]'); await p.click("#mkSubmit"); },
  }],
  ["form-contacto", "vista", {
    demo: async (p) => { await fichaDemo(p); await p.click("#cdAddCon"); await p.fill("#ctMail", "ana@"); await p.fill("#ctTel", "12"); await p.click('#ctForm [type="submit"]'); },
    react: async (p) => { await fichaReact(p); await p.click("#cdAddCon"); await p.fill("#ctMail", "ana@"); await p.fill("#ctTel", "12"); await p.click('#ctForm [type="submit"]'); },
  }],
];

async function sacar(p, captura, archivo) {
  if (captura === "entera" || captura === "vista") return p.screenshot({ path: archivo, fullPage: captura === "entera" });
  const card = p.locator(captura).locator("xpath=ancestor::section[contains(@class,'pv-card')][1]");
  await card.scrollIntoViewIfNeeded();
  return card.screenshot({ path: archivo });
}

const navegador = await chromium.launch();
const soloForms = process.argv.includes("--solo");
async function entrar(ctx) {
  const pr = await ctx.newPage();
  await pr.goto(`${REACT}/login`);
  await pr.getByLabel("Correo").fill("doble.e2e@example.com");
  await pr.getByLabel("Contraseña", { exact: true }).fill("E2e-Clave-Segura-123");
  await pr.getByRole("button", { name: /Iniciar sesión/ }).click();
  await pr.waitForURL(/\/admin/);
  return pr;
}
const consola = [];
for (const ancho of [1440, 390]) {
  const alto = ancho > 600 ? 900 : 844;
  const ctxDemo = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL" });
  const ctxReact = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL", timezoneId: "America/Santiago" });
  const pr = await entrar(ctxReact);
  pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && consola.push(`${ancho}px ${m.type()}: ${m.text()}`));
  pr.on("pageerror", (e) => consola.push(`${ancho}px pageerror: ${e.message}`));
  const pd = await ctxDemo.newPage();
  for (const [nombre, captura, hacer] of ESTADOS) {
    if (soloForms && !process.argv.includes(nombre)) continue;
    await hacer.demo(pd);
    await pd.waitForTimeout(350);
    await sacar(pd, captura, `${SALIDA}/${nombre}-demo-${ancho}.png`);
    await hacer.react(pr);
    await pr.waitForTimeout(450);
    await sacar(pr, captura, `${SALIDA}/${nombre}-react-${ancho}.png`);
  }
  await ctxDemo.close();
  await ctxReact.close();
}

// Desborde horizontal de 320 a 1920 px, en la lista, la ficha y los formularios.
const desbordes = [];
if (!soloForms) {
  for (const ancho of [320, 360, 390, 768, 1024, 1280, 1440, 1920]) {
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: 900 }, locale: "es-CL", timezoneId: "America/Santiago" });
    const pr = await entrar(ctx);
    pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && consola.push(`${ancho}px ${m.type()}: ${m.text()}`));
    const medir = async (que) => {
      const w = await pr.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (w > 0) desbordes.push(`${ancho}px ${que}: ${w}px`);
    };
    await listaReact(pr); await medir("lista");
    await fichaReact(pr); await medir("ficha");
    await pr.click("#cdMoreT").catch(() => {}); await medir("ficha con tiendas");
    await pr.click("#cdEdit"); await pr.waitForTimeout(300); await medir("Editar cliente");
    await ctx.close();
  }
}
console.log(desbordes.length ? `Desbordes:\n  ${desbordes.join("\n  ")}` : "Sin desborde de 320 a 1920 px.");
console.log(consola.length ? `Consola de React:\n  ${[...new Set(consola)].join("\n  ")}` : "Consola de React sin advertencias ni errores.");

// Lado a lado.
const p = await navegador.newPage();
for (const [nombre] of ESTADOS) {
  if (soloForms && !process.argv.includes(nombre)) continue;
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
