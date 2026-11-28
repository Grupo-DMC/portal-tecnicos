// Panel de técnico: la demo (panel-operacion.html › #tp) y React lado a lado.
// Inicio (con y sin visita en curso), Mis visitas (cada filtro e historial), Mi cuenta, la visita
// (programada, en curso, de ayudante, completada y cancelada), los paneles laterales, el selector
// de fecha, las 6 secciones del acta, los paneles de trabajos, problema y firma, la revisión, la
// pantalla final y corregir el acta.
// Uso: node scripts/capturas-tecnico.mjs [--salida docs/capturas/tecnico] [--demo ruta] [--anchos 320,390,768,1440] [--solo nombre,…]
// React tiene que estar arriba en el puerto 3200 (scripts/demo-local.mjs). Antes de cada ancho se
// vuelven a sembrar las visitas del técnico (scripts/semillas-tecnico.mjs): el flujo cierra el acta.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import sql from "mssql";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const DEMO = arg("--demo", "C:/Users/EQUIPO/Downloads/panel-operacion (1).html");
const SALIDA = resolve(arg("--salida", "docs/capturas/tecnico"));
const ANCHOS = arg("--anchos", "320,390,768,1440").split(",").map(Number);
const SOLO = arg("--solo", "") ? new Set(arg("--solo", "").split(",")) : null;
const REACT = "http://localhost:3200";
mkdirSync(SALIDA, { recursive: true });

const env = Object.fromEntries(readFileSync(".env.test", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim()]; }));
async function folios() {
  const pool = await new sql.ConnectionPool({ server: env.TEST_DB_SERVER, port: Number(env.TEST_DB_PORT ?? 1433), database: "dmc_test_demo0001", user: env.TEST_DB_USER, password: env.TEST_DB_PASSWORD, options: { encrypt: true, trustServerCertificate: true } }).connect();
  const r = await pool.request().query(`SELECT folio, trabajo_solicitado AS t, estado FROM tecnico.visita WHERE activo = 1 AND indicaciones_acceso = N'[semilla-tecnico]' ORDER BY id`);
  await pool.close();
  const by = (re) => r.recordset.find((x) => re.test(x.t))?.folio;
  return {
    curso: by(/^Calibrar las antenas de la entrada/), hoy: by(/^Revisar piso/), conAyu: by(/^Instalar 2 antenas/),
    ayudante: by(/^Volver a instalar/), atrasada: by(/^La antena de la salida/), manana: by(/^Retirar las antenas/),
    completada: by(/^Calibrar antenas y revisar/), cancelada: r.recordset.find((x) => x.estado === "CANCELADA")?.folio,
  };
}
const DF = { curso: "V-2026-01086", hoy: "V-2026-01087", conAyu: "V-2026-01088", ayudante: "V-2026-01089", atrasada: "V-2026-01085", manana: "V-2026-01091", completada: "V-2026-01070" };

let PNG = null, WEBM = null;
async function medios(nav) {
  const p = await nav.newPage({ viewport: { width: 400, height: 300 } });
  await p.setContent(`<body style="margin:0"><div style="width:400px;height:300px;background:linear-gradient(135deg,#6A1F7E,#E2A13B)"></div></body>`);
  PNG = await p.screenshot({ type: "png" });
  const b64 = await p.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 320; c.height = 240; const x = c.getContext("2d");
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: "video/webm" }); const partes = [];
    rec.ondataavailable = (e) => partes.push(e.data);
    let t = 0; const iv = setInterval(() => { x.fillStyle = `hsl(${(t += 12) % 360} 60% 50%)`; x.fillRect(0, 0, 320, 240); }, 60);
    rec.start(); await new Promise((r) => setTimeout(r, 2000)); rec.stop(); clearInterval(iv);
    await new Promise((r) => (rec.onstop = r));
    const buf = await new Blob(partes, { type: "video/webm" }).arrayBuffer();
    let s = ""; new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b))); return btoa(s);
  });
  WEBM = Buffer.from(b64, "base64");
  writeFileSync(resolve(SALIDA, "_prueba.webm"), WEBM);
  await p.close();
}

const espera = (p, ms = 350) => p.waitForTimeout(ms);
const demoIr = async (p, hash) => { await p.goto("about:blank"); await p.goto(`${pathToFileURL(DEMO).href}#${hash}`); await espera(p, 400); };
const reactIr = async (p, ruta) => { await p.goto(`${REACT}${ruta}`); await p.waitForLoadState("networkidle").catch(() => {}); await espera(p, 500); };
const vis = (p, sel) => p.locator(`${sel}:visible`).first();

async function llenarHasta(p, hasta, demo) {
  // Sección 1
  await p.locator("#tfNom").fill("Ana Gutiérrez");
  await p.locator("#tfRut").fill("16.842.335-1");
  await p.locator("#tfTel").fill("2 2345 6789");
  await p.locator('[data-tfa="save"][data-ref="s1"]').click(); await espera(p, 300);
  if (hasta === 1) return;
  // Sección 2: el primer trabajo, con su primera opción
  await p.locator('.tf-addw[data-tfa="trab"]').first().click(); await espera(p, 400);
  await p.locator("#tfTrab .tf-ck input").first().check(); await espera(p, 200);
  const mas = p.locator('#tfTrab button[aria-label="Más"]');
  if (await mas.count()) await mas.first().click();
  else if (await p.locator("#tfTrab .tf-opt input").count()) await p.locator("#tfTrab .tf-opt input").first().check();
  await p.locator("#tfTrabGo").click(); await espera(p, 400);
  await p.locator('[data-tfa="save"][data-ref="s2"]').click(); await espera(p, 300);
  if (hasta === 2) return;
  // Sección 3
  const resolvi = p.getByRole("button", { name: "Lo resolví" });
  for (let i = 0; i < (await resolvi.count()); i++) await resolvi.nth(i).click();
  await p.locator('[data-tfa="save"][data-ref="s3"]').click(); await espera(p, 300);
  if (hasta === 3) return;
  await p.locator('[data-tfa="save"][data-ref="s4"]').click(); await espera(p, 300);
  if (hasta === 4) return;
  // Sección 5: una foto y un video
  await p.locator('input[data-tfm="wf-gal"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG }); await espera(p, 800);
  await p.locator('input[data-tfm="wv"]').setInputFiles({ name: "video.webm", mimeType: "video/webm", buffer: WEBM }); await espera(p, demo ? 900 : 4000);
  await p.locator('[data-tfa="save"][data-ref="s5"]').click(); await espera(p, 300);
  if (hasta === 5) return;
  await firmar(p);
}
async function firmar(p) {
  await p.locator('[data-tfa="sign"]').click(); await espera(p, 500);
  const c = await p.locator("#sgPad").boundingBox();
  await p.mouse.move(c.x + 30, c.y + c.height / 2); await p.mouse.down();
  for (let i = 0; i < 30; i++) await p.mouse.move(c.x + 30 + i * 8, c.y + c.height / 2 + Math.sin(i / 2) * 30);
  await p.mouse.up();
  await p.getByRole("button", { name: "Confirmar firma" }).click(); await espera(p, 500);
}
const abrirSec = async (p, k) => { const b = p.locator(`#tf-${k} .tf-sh`); if ((await b.getAttribute("aria-expanded")) !== "true") await b.click(); await espera(p, 300); };

// [nombre, página entera, { demo, react }]. `f` = folios de React de esta pasada.
const ESTADOS = [
  ["inicio-curso", true, { demo: (p) => demoIr(p, "panel-tecnico"), react: (p) => reactIr(p, "/tecnico") }],
  ...["todas", "hoy", "curso", "atrasadas", "proximas"].map((f) => [`visitas-${f}`, true, {
    demo: async (p) => { await demoIr(p, "tec-visitas"); await p.click(`[data-tpfil="${f}"]`); await espera(p); },
    react: async (p) => { await reactIr(p, "/tecnico/visitas"); await vis(p, ".tp-chips button").waitFor(); await p.locator(".tp-chips button").nth(["todas", "hoy", "curso", "atrasadas", "proximas"].indexOf(f)).click(); await espera(p); },
  }]),
  ["visitas-historial-todo", true, {
    demo: async (p) => { await demoIr(p, "tec-visitas"); await p.click('[data-tph="0"]'); await espera(p); },
    react: async (p) => { await reactIr(p, "/tecnico/visitas"); await p.getByRole("button", { name: "Todo" }).click(); await espera(p); },
  }],
  ["cuenta", true, { demo: (p) => demoIr(p, "tec-cuenta"), react: (p) => reactIr(p, "/tecnico/cuenta") }],
  ...[["programada", "hoy"], ["en-curso", "curso"], ["ayudante", "ayudante"], ["completada", "completada"]].map(([n, k]) => [`visita-${n}`, true, {
    demo: async (p) => { await demoIr(p, `tec-${DF[k].toLowerCase()}`); await p.locator("details.tp-box").first().evaluate((d) => (d.open = true)); await espera(p, 200); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f[k]}`); await p.locator("details.tp-box").first().evaluate((d) => (d.open = true)); await espera(p, 200); },
  }]),
  ["visita-cancelada", true, {
    demo: async (p) => { await demoIr(p, `tec-${DF.manana.toLowerCase()}`); await p.locator("details.tp-other").evaluate((d) => (d.open = true)); await p.click('[data-tp="cancel"]'); await p.fill("#trNota", "La tienda cerró por inventario."); await p.click("#tpActGo"); await espera(p); await demoIr(p, `tec-${DF.manana.toLowerCase()}`); },
    react: (p, f) => reactIr(p, `/tecnico/visita/${f.cancelada}`),
  }],
  ["hoja-detalle", false, {
    demo: async (p) => { await demoIr(p, "tec-visitas"); await p.click(`[data-tpdet="${DF.completada}"]`); await espera(p, 400); },
    react: async (p) => { await reactIr(p, "/tecnico/visitas"); await p.locator("button.tp-card").first().click(); await p.locator("#tpDet .tp-dhero").waitFor(); await espera(p, 600); },
  }],
  ["hoja-agregar", false, {
    demo: async (p) => { await demoIr(p, "tec-visitas"); await p.click('[data-tp="add"]'); await espera(p, 400); },
    react: async (p) => { await reactIr(p, "/tecnico/visitas"); await p.getByRole("button", { name: "Agregar visita" }).click(); await espera(p, 400); },
  }],
  ["selector-fecha", false, {
    demo: async (p) => { await demoIr(p, "tec-visitas"); await p.click('[data-tp="add"]'); await espera(p, 300); await p.click('[data-dp="taFecha"]'); await espera(p, 300); },
    react: async (p) => { await reactIr(p, "/tecnico/visitas"); await p.getByRole("button", { name: "Agregar visita" }).click(); await espera(p, 300); await p.locator("#taFecha").click(); await espera(p, 500); },
  }],
  ...[["re", "Reagendar visita"], ["no", "No se pudo realizar"], ["cancel", "Cancelar la visita"]].map(([k, l]) => [`hoja-${k}`, false, {
    demo: async (p) => { await demoIr(p, `tec-${DF.hoy.toLowerCase()}`); await p.locator("details.tp-other").evaluate((d) => (d.open = true)); await p.click(`[data-tp="${k}"]`); await espera(p, 400); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f.hoy}`); await p.locator("details.tp-other").evaluate((d) => (d.open = true)); await p.getByRole("button", { name: l, exact: true }).click(); await espera(p, 400); },
  }]),
  ...[1, 2, 3, 4, 5, 6].map((n) => [`acta-s${n}`, true, {
    demo: async (p) => { await demoIr(p, `tec-f-${DF.curso.toLowerCase()}`); await abrirSec(p, `s${n}`); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f.curso}/acta`); await abrirSec(p, `s${n}`); },
  }]),
  ["hoja-trabajos", false, {
    demo: async (p) => { await demoIr(p, `tec-f-${DF.curso.toLowerCase()}`); await abrirSec(p, "s2"); await p.locator('.tf-addw[data-tfa="trab"]').first().click(); await espera(p, 300); await p.locator("#tfTrab .tf-ck input").first().check(); await espera(p, 300); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f.curso}/acta`); await abrirSec(p, "s2"); await p.locator('.tf-addw[data-tfa="trab"]').first().click(); await espera(p, 300); await p.locator("#tfTrab .tf-ck input").first().check(); await espera(p, 300); },
  }],
  ["hoja-problema", false, {
    demo: async (p) => { await demoIr(p, `tec-f-${DF.curso.toLowerCase()}`); await abrirSec(p, "s3"); await p.locator('.tf-addw.box').click(); await espera(p, 300); await p.locator("#tfProbB [data-tfpt]").first().click(); await espera(p, 300); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f.curso}/acta`); await abrirSec(p, "s3"); await p.locator('.tf-addw.box').click(); await espera(p, 300); await p.locator('#tfProbB [aria-label="Tipo de problema"] button').first().click(); await espera(p, 300); },
  }],
  ["hoja-firma", false, {
    demo: async (p) => { await demoIr(p, `tec-f-${DF.curso.toLowerCase()}`); await abrirSec(p, "s6"); await p.click('[data-tfa="sign"]'); await espera(p, 400); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f.curso}/acta`); await abrirSec(p, "s6"); await p.click('[data-tfa="sign"]'); await espera(p, 400); },
  }],
  ["revision", true, {
    demo: async (p) => { await demoIr(p, `tec-f-${DF.curso.toLowerCase()}`); await llenarHasta(p, 6, true); await p.click('[data-tfa="review"]'); await espera(p, 400); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f.curso}/acta`); await llenarHasta(p, 6, false); await p.click('[data-tfa="review"]'); await espera(p, 400); },
  }],
  ["final", true, {
    demo: async (p) => { await p.click('[data-tfa="commit"]'); await espera(p, 500); },
    react: async (p) => { await p.click('[data-tfa="commit"]'); await p.locator(".tf-done").waitFor({ timeout: 20000 }); await espera(p, 500); },
    sigue: true,
  }],
  ["corregir", true, {
    demo: async (p) => { await p.goto(`${pathToFileURL(DEMO).href}#tec-e-${DF.curso.toLowerCase()}`); await espera(p, 400); },
    react: async (p, f) => { await reactIr(p, `/tecnico/visita/${f.curso}/corregir`); },
    sigue: true,
  }],
  ["inicio-sin-curso", true, {
    demo: async (p) => { await p.goto(`${pathToFileURL(DEMO).href}#panel-tecnico`); await espera(p, 400); },
    react: (p) => reactIr(p, "/tecnico"),
    sigue: true,
  }],
];

const nav = await chromium.launch();
await medios(nav);
for (const ancho of ANCHOS) {
  execFileSync("node", ["scripts/semillas-tecnico.mjs"], { stdio: "inherit" });
  const f = await folios();
  const alto = ancho > 600 ? 900 : 760;
  const ctxDemo = await nav.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL" });
  const ctxReact = await nav.newContext({ viewport: { width: ancho, height: alto }, locale: "es-CL", timezoneId: "America/Santiago" });
  const pr = await ctxReact.newPage();
  const consola = [];
  pr.on("console", (m) => (m.type() === "warning" || m.type() === "error") && consola.push(`${m.type()}: ${m.text()}`));
  await pr.goto(`${REACT}/login`);
  await pr.getByLabel("Correo").fill("doble.e2e@example.com");
  await pr.getByLabel("Contraseña", { exact: true }).fill("E2e-Clave-Segura-123");
  await pr.getByRole("button", { name: /Iniciar sesión/ }).click();
  await pr.waitForURL(/\/admin/);
  await pr.getByRole("button", { name: /Ir al panel de técnico|Técnico/ }).first().click();
  await pr.waitForURL(/\/tecnico/);
  const pd = await ctxDemo.newPage();
  for (const [nombre, entera, hacer] of ESTADOS) {
    if (SOLO && !SOLO.has(nombre) && !hacer.sigue) continue;
    try { await hacer.demo(pd); await pd.screenshot({ path: `${SALIDA}/${nombre}-demo-${ancho}.png`, fullPage: entera }); }
    catch (e) { console.log(`demo ${nombre} ${ancho}: ${e.message.split("\n")[0]}`); }
    try { await hacer.react(pr, f); await pr.screenshot({ path: `${SALIDA}/${nombre}-react-${ancho}.png`, fullPage: entera }); }
    catch (e) { console.log(`react ${nombre} ${ancho}: ${e.message.split("\n")[0]}`); }
  }
  // Desborde horizontal en React, en las pantallas principales.
  for (const ruta of ["/tecnico", "/tecnico/visitas", "/tecnico/cuenta", `/tecnico/visita/${f.hoy}`]) {
    await reactIr(pr, ruta);
    const sobra = await pr.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (sobra > 0) console.log(`Desborde de ${sobra}px en ${ruta} a ${ancho}px`);
  }
  if (consola.length) console.log(`Consola de React a ${ancho}px:\n  ${[...new Set(consola)].join("\n  ")}`);
  await ctxDemo.close();
  await ctxReact.close();
}

// Lado a lado: demo | React, por estado y ancho.
const p = await nav.newPage();
for (const [nombre] of ESTADOS) {
  for (const ancho of ANCHOS) {
    let img;
    try { img = (lado) => `data:image/png;base64,${readFileSync(`${SALIDA}/${nombre}-${lado}-${ancho}.png`).toString("base64")}`; img("demo"); img("react"); } catch { continue; }
    const w = ancho > 1000 ? 1000 : ancho;
    await p.setViewportSize({ width: w * 2 + 48, height: 600 });
    await p.setContent(`<body style="margin:0;padding:8px;display:flex;gap:16px;align-items:flex-start;background:#222;font:14px sans-serif;color:#fff">
      ${["demo", "react"].map((l) => `<figure style="margin:0;width:${w}px"><figcaption style="padding:6px 0">${l} · ${nombre} · ${ancho}px</figcaption>
        <img src="${img(l)}" style="display:block;width:${w}px"></figure>`).join("")}</body>`);
    await p.waitForTimeout(120);
    await p.screenshot({ path: `${SALIDA}/lado-${nombre}-${ancho}.png`, fullPage: true });
  }
}
await nav.close();
console.log("Capturas en", SALIDA);
