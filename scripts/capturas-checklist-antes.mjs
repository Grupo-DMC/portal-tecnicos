// Estado de partida del Checklist: la demo y React (versión vieja), pestaña por pestaña, a 1440 px.
// React en el puerto 3200 (scripts/demo-local.mjs). Guarda en docs/capturas/checklist/antes/.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
const DEMO = "C:/Users/EQUIPO/Downloads/panel-operacion.html";
const SALIDA = "docs/capturas/checklist/antes";
mkdirSync(SALIDA, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-CL" });
const d = await ctx.newPage();
await d.goto(pathToFileURL(DEMO).href + "#checklist");
await d.locator("#ckTabs button").first().waitFor();
const tabs = ["req", "mot", "tipo", "trab", "com", "ges", "est", "car"];
for (const t of tabs) {
  await d.click(`#ckt-${t}`); await d.waitForTimeout(250);
  await d.screenshot({ path: `${SALIDA}/demo-${t}.png`, fullPage: true });
}
const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-CL" });
const r = await ctx2.newPage();
await r.goto("http://localhost:3200/login");
await r.getByLabel("Correo").fill("doble.e2e@example.com");
await r.getByLabel("Contraseña", { exact: true }).fill("E2e-Clave-Segura-123");
await r.getByRole("button", { name: /Iniciar sesión/ }).click();
await r.waitForURL(/\/admin/);
await r.goto("http://localhost:3200/admin/checklist");
await r.waitForTimeout(1500);
const nombres = await r.locator('[role="tab"]').allTextContents();
console.log(nombres);
for (let i = 0; i < nombres.length; i++) {
  await r.locator('[role="tab"]').nth(i).click(); await r.waitForTimeout(500);
  await r.screenshot({ path: `${SALIDA}/react-${i}.png`, fullPage: true });
}
await b.close();
