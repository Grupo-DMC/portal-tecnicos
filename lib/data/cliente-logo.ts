import "server-only";
import { consultaCon, F_TS, num, paramIds, subIds, sql } from "@/lib/data/sql";
import { ajeno } from "@/lib/db/esquema";
import { log } from "@/lib/log";

// Logo de cada cliente, SOLO LECTURA. Lo sube y lo quita sys_clientes (su panel
// interno) en clientes.cliente_logo de DMC_Core: PNG o WebP de hasta 512 KB, uno
// por cliente. Acá se muestra en la lista y la ficha de Clientes en vez de la
// inicial; sin logo, queda la inicial.
//
// La tabla no es de esta app (no está en OBJETOS ni en las migraciones): el
// nombre lo da `ajeno("cliente_logo")`, que sigue a DB_SCHEMA_CLIENTES. En
// DMC_Contingencia no existe, así que antes de leer se comprueba una vez que
// esté y que la cuenta pueda leerla (OBJECT_ID + HAS_PERMS_BY_NAME), y el
// resultado se guarda unos minutos. Sin tabla o sin permiso todo devuelve
// «sin logo» y queda una sola línea de log por cambio de estado, no una por
// página.

/** Cada cuánto se vuelve a mirar si la tabla está (la migración de sys_clientes puede llegar con la app andando). */
const REVISAR_CADA_MS = 10 * 60_000;
/** Si la comprobación misma falló (base caída), se reintenta antes. */
const REINTENTAR_MS = 30_000;

/** 208 = «Invalid object name» (la tabla no existe); 229/230 = sin permiso. */
const ERRORES_SIN_TABLA = new Set([208, 229, 230]);

let cache: { tabla: string; hasta: number; ok: Promise<boolean> } | null = null;
/** El último estado anunciado en el log, para no repetirlo. */
let anunciado: { tabla: string; ok: boolean } | null = null;

function anunciar(tabla: string, ok: boolean) {
  if (anunciado?.tabla === tabla && anunciado.ok === ok) return;
  anunciado = { tabla, ok };
  log.info("cliente.logo", { tabla, disponible: ok });
}

async function comprobar(tabla: string): Promise<boolean> {
  try {
    const [f] = await consultaCon<{ ok: number }>(
      `SELECT CASE WHEN OBJECT_ID(@tabla, 'U') IS NOT NULL
                    AND HAS_PERMS_BY_NAME(@tabla, 'OBJECT', 'SELECT') = 1 THEN 1 ELSE 0 END AS ok`,
      [["tabla", sql.NVarChar(260), tabla]]
    );
    const ok = Boolean(f?.ok);
    anunciar(tabla, ok);
    return ok;
  } catch (err) {
    log.warn("cliente.logo.comprobar", { err, tabla });
    if (cache?.tabla === tabla) cache.hasta = Date.now() + REINTENTAR_MS;
    return false;
  }
}

/** El nombre calificado de la tabla de logos, o null si no está o no se puede leer. */
async function tablaDeLogos(): Promise<string | null> {
  const tabla = ajeno("cliente_logo");
  const ahora = Date.now();
  if (!cache || cache.tabla !== tabla || cache.hasta <= ahora) {
    cache = { tabla, hasta: ahora + REVISAR_CADA_MS, ok: comprobar(tabla) };
  }
  return (await cache.ok) ? tabla : null;
}

/**
 * Un error al leer: si es que la tabla desapareció o se quitó el permiso, se
 * marca como no disponible sin ensuciar el log; lo demás se registra. Nunca
 * se propaga: un logo nunca rompe la página.
 */
function alFallar(err: unknown, tabla: string) {
  const n = (err as { number?: number })?.number;
  if (typeof n === "number" && ERRORES_SIN_TABLA.has(n)) {
    cache = { tabla, hasta: Date.now() + REVISAR_CADA_MS, ok: Promise.resolve(false) };
    anunciar(tabla, false);
    return;
  }
  log.warn("cliente.logo", { err, tabla });
}

/**
 * Marca de tiempo del logo de cada cliente que tiene uno (sin los bytes), por
 * id. Sirve para saber si pedir la imagen y para romper la caché con ?v=.
 * Sin `ids`, todos.
 */
export async function versionesDeLogos(ids?: readonly number[]): Promise<Record<number, string>> {
  if (ids && !ids.length) return {};
  const tabla = await tablaDeLogos();
  if (!tabla) return {};
  try {
    const filas = await consultaCon<{ cliente_id: number | string; en: string }>(
      `SELECT cliente_id, ${F_TS("actualizado_en")} AS en
         FROM ${tabla}
        ${ids ? `WHERE cliente_id IN ${subIds("ids")}` : ""}`,
      ids ? [paramIds("ids", ids)] : []
    );
    const salida: Record<number, string> = {};
    for (const f of filas) salida[num(f.cliente_id)] = f.en;
    return salida;
  } catch (err) {
    alFallar(err, tabla);
    return {};
  }
}

/** La marca de tiempo del logo de un cliente, o null si no tiene. */
export async function versionDeLogo(clienteId: number): Promise<string | null> {
  return (await versionesDeLogos([clienteId]))[clienteId] ?? null;
}

/** Los bytes del logo de un cliente, o null si no tiene (o no hay tabla de logos). */
export async function getLogoDeCliente(clienteId: number): Promise<{ mime: string; bytes: Buffer } | null> {
  const tabla = await tablaDeLogos();
  if (!tabla) return null;
  try {
    const [f] = await consultaCon<{ mime: string; contenido: Buffer | null }>(
      `SELECT mime, contenido FROM ${tabla} WHERE cliente_id = @id`,
      [["id", sql.BigInt, clienteId]]
    );
    return f?.contenido ? { mime: f.mime, bytes: f.contenido } : null;
  } catch (err) {
    alFallar(err, tabla);
    return null;
  }
}

/** Solo para los tests: olvida la comprobación guardada. */
export function olvidarComprobacionDeLogos() {
  cache = null;
  anunciado = null;
}
