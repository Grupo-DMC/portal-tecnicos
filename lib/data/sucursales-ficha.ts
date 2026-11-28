import { normalizar } from "@/lib/ui/normalizar";
import "server-only";
import { consultaCon, enTransaccion, num, sql, F_FECHA, F_HORA, type Parametro } from "@/lib/data/sql";
import { cancelarVisitasVencidas } from "@/lib/data/vencimiento";
import { sincronizarNombresDeSucursales, type DatosSucursalLote } from "@/lib/data/maestros";
import { patronBusqueda } from "@/lib/ui/filtros-visitas";
import { ESTADO_PROBLEMA_CIERRE } from "@/lib/ui/estado";
import { REGIONES, REGIONES_CORTAS, regionCorta } from "@/lib/ui/regiones";
import { T } from "@/lib/db/esquema";
import {
  FILTRO_SUCURSALES_INICIAL,
  POR_PAGINA_HISTORIAL_SUCURSAL,
  POR_PAGINA_SUCURSALES,
  type FiltroSucursales,
} from "@/lib/ui/sucursales";
import type { EstadoVisita } from "@/lib/types";

// Sucursales (panel-operacion.html › renderSucursales, suMatch, renderSucursal y
// renderSdHist). La lista se filtra y se pagina en SQL, de a 20, y los
// indicadores salen de una sola consulta agregada: nunca se bajan las ~460
// sucursales para filtrarlas en el navegador. La ficha cuenta sus visitas en
// SQL y el historial se pagina en el servidor, de a 15.

const CI_AI = "COLLATE Latin1_General_CI_AI";

export { POR_PAGINA_SUCURSALES, POR_PAGINA_HISTORIAL_SUCURSAL, FILTRO_SUCURSALES_INICIAL };
export type { FiltroSucursales };

export interface FilaSucursalLista {
  id: number;
  nombre: string;
  clienteId: number;
  cliente: string;
  marca: string;
  mall: string | null;
  direccion: string;
  comuna: string;
  region: string;
  codigo: string | null;
  activo: boolean;
  /** suPlan de la demo: en plan por su cliente, por cuenta propia o no. */
  plan: "cliente" | "propio" | "no";
  /** Hasta cuándo dura la garantía, YYYY-MM-DD, solo si sigue vigente hoy. */
  garantiaHasta: string | null;
  remota: boolean | null;
}

export interface IndicadoresSucursales {
  activas: number;
  inactivas: number;
  plan: number;
  garantia: number;
  remotas: number;
  /** Clientes con alguna sucursal. */
  clientes: number;
  /** Malls distintos con tiendas activas. */
  malls: number;
}

export interface PaginaSucursales {
  filas: FilaSucursalLista[];
  total: number;
  pagina: number;
}

/** Plan y garantía de cada sucursal, calculados igual en la lista y en los indicadores. */
const CALCULO = `CROSS APPLY (SELECT
       CASE WHEN c.plan_calibracion = 1 THEN 'cliente' WHEN s.plan_calibracion = 1 THEN 'propio' ELSE 'no' END AS en_plan,
       CASE WHEN s.fecha_instalacion IS NOT NULL AND ISNULL(s.garantia_meses, c.garantia_meses) IS NOT NULL
            THEN DATEADD(month, ISNULL(s.garantia_meses, c.garantia_meses), s.fecha_instalacion) END AS gar_hasta) x`;

const DESDE_LISTA = `FROM ${T.sucursal} s
       JOIN ${T.cliente} c ON c.id = s.cliente_id
       JOIN ${T.marca} mk ON mk.id = s.marca_id
       LEFT JOIN ${T.mall} ml ON ml.id = s.mall_id
       ${CALCULO}`;

/** Activas, en plan, con garantía y remotas (todas activas), más el resumen de la cabecera. */
export async function indicadoresDeSucursales(hoy: string): Promise<IndicadoresSucursales> {
  const [f] = await consultaCon<Record<keyof IndicadoresSucursales, number>>(
    `SELECT SUM(CASE WHEN s.activo = 1 THEN 1 ELSE 0 END) AS activas,
            SUM(CASE WHEN s.activo = 0 THEN 1 ELSE 0 END) AS inactivas,
            SUM(CASE WHEN s.activo = 1 AND x.en_plan <> 'no' THEN 1 ELSE 0 END) AS [plan],
            SUM(CASE WHEN s.activo = 1 AND x.gar_hasta >= @hoy THEN 1 ELSE 0 END) AS garantia,
            SUM(CASE WHEN s.activo = 1 AND s.remota = 1 THEN 1 ELSE 0 END) AS remotas,
            COUNT(DISTINCT s.cliente_id) AS clientes,
            COUNT(DISTINCT CASE WHEN s.activo = 1 THEN s.mall_id END) AS malls
       FROM ${T.sucursal} s
       JOIN ${T.cliente} c ON c.id = s.cliente_id
       ${CALCULO}`,
    [["hoy", sql.Date, hoy]]
  );
  return {
    activas: num(f?.activas),
    inactivas: num(f?.inactivas),
    plan: num(f?.plan),
    garantia: num(f?.garantia),
    remotas: num(f?.remotas),
    clientes: num(f?.clientes),
    malls: num(f?.malls),
  };
}

/** La región como está guardada puede ser la larga o la corta («La Araucanía» / «Araucanía»). */
function variantesRegion(r: string): [string, string] {
  const corta = regionCorta(r);
  const i = REGIONES_CORTAS.indexOf(corta);
  return i >= 0 ? [REGIONES[i], corta] : [r, r];
}

/** suMatch de la demo, en SQL. */
function condiciones(f: FiltroSucursales, hoy: string): { donde: string[]; params: Parametro[] } {
  const donde: string[] = [];
  const params: Parametro[] = [["hoy", sql.Date, hoy]];
  const q = f.q.trim();
  if (q) {
    donde.push(`(s.nombre ${CI_AI} LIKE @q OR ml.nombre ${CI_AI} LIKE @q OR s.comuna ${CI_AI} LIKE @q OR s.codigo ${CI_AI} LIKE @q
                 OR s.direccion ${CI_AI} LIKE @q OR c.nombre_fantasia ${CI_AI} LIKE @q OR mk.nombre ${CI_AI} LIKE @q)`);
    params.push(["q", sql.NVarChar(200), patronBusqueda(q.slice(0, 100))]);
  }
  if (f.est) donde.push(`s.activo = ${f.est === "activa" ? 1 : 0}`);
  if (f.cliente && Number(f.cliente) > 0) {
    donde.push("s.cliente_id = @cliente");
    params.push(["cliente", sql.BigInt, Number(f.cliente)]);
  }
  if (f.mall === "calle") donde.push("s.mall_id IS NULL");
  else if (f.mall && Number(f.mall) > 0) {
    donde.push("s.mall_id = @mall");
    params.push(["mall", sql.BigInt, Number(f.mall)]);
  }
  if (f.region) {
    const [larga, corta] = variantesRegion(f.region);
    donde.push(`(s.region ${CI_AI} = @reg1 OR s.region ${CI_AI} = @reg2)`);
    params.push(["reg1", sql.NVarChar(80), larga], ["reg2", sql.NVarChar(80), corta]);
  }
  if (f.comuna) {
    donde.push(`s.comuna ${CI_AI} = @comuna`);
    params.push(["comuna", sql.NVarChar(80), f.comuna.slice(0, 80)]);
  }
  if (f.gar === "si") donde.push("x.gar_hasta >= @hoy");
  if (f.gar === "no") donde.push("(x.gar_hasta IS NULL OR x.gar_hasta < @hoy)");
  if (f.rem === "si") donde.push("s.remota = 1");
  if (f.rem === "no") donde.push("s.remota = 0");
  if (f.plan === "si") donde.push("x.en_plan <> 'no'");
  if (f.plan === "no") donde.push("x.en_plan = 'no'");
  return { donde, params };
}

/** Una página de la lista: ordenada por cliente y nombre, de a 20. */
export async function paginaDeSucursales(f: FiltroSucursales, hoy: string): Promise<PaginaSucursales> {
  const { donde, params } = condiciones(f, hoy);
  const where = donde.length ? `WHERE ${donde.join(" AND ")}` : "";
  const [{ n }] = await consultaCon<{ n: number }>(`SELECT COUNT(*) AS n ${DESDE_LISTA} ${where}`, params);
  const total = num(n);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA_SUCURSALES));
  const pagina = Math.min(Math.max(1, Math.floor(f.pagina) || 1), paginas);
  const filas = total
    ? await consultaCon<{
        id: number;
        nombre: string;
        cliente_id: number;
        cliente: string;
        marca: string;
        mall: string | null;
        direccion: string;
        comuna: string;
        region: string;
        codigo: string | null;
        activo: boolean;
        en_plan: "cliente" | "propio" | "no";
        gar_hasta: string | null;
        remota: boolean | null;
      }>(
        `SELECT s.id, s.nombre, s.cliente_id, c.nombre_fantasia AS cliente, mk.nombre AS marca, ml.nombre AS mall,
                s.direccion, s.comuna, s.region, s.codigo, s.activo, x.en_plan,
                CASE WHEN x.gar_hasta >= @hoy THEN ${F_FECHA("x.gar_hasta")} END AS gar_hasta, s.remota
           ${DESDE_LISTA} ${where}
          ORDER BY c.nombre_fantasia, s.nombre, s.id
          OFFSET @salto ROWS FETCH NEXT @tam ROWS ONLY`,
        [...params, ["salto", sql.Int, (pagina - 1) * POR_PAGINA_SUCURSALES], ["tam", sql.Int, POR_PAGINA_SUCURSALES]]
      )
    : [];
  return {
    total,
    pagina,
    filas: filas.map((r) => ({
      id: num(r.id),
      nombre: r.nombre,
      clienteId: num(r.cliente_id),
      cliente: r.cliente,
      marca: r.marca,
      mall: r.mall,
      direccion: r.direccion,
      comuna: r.comuna,
      region: r.region,
      codigo: r.codigo,
      activo: Boolean(r.activo),
      plan: r.en_plan,
      garantiaHasta: r.gar_hasta,
      remota: r.remota === null ? null : Boolean(r.remota),
    })),
  };
}

export interface OpcionesFiltroSucursales {
  clientes: { id: number; nombre: string }[];
  malls: { id: number; nombre: string }[];
  comunas: string[];
}

/** suFillFilters: los clientes y malls que tienen sucursales, y las comunas donde hay. */
export async function opcionesDeFiltroSucursales(): Promise<OpcionesFiltroSucursales> {
  const [clientes, malls, comunas] = await Promise.all([
    consultaCon<{ id: number; nombre: string }>(
      `SELECT c.id, c.nombre_fantasia AS nombre FROM ${T.cliente} c
        WHERE EXISTS (SELECT 1 FROM ${T.sucursal} s WHERE s.cliente_id = c.id)`,
      []
    ),
    consultaCon<{ id: number; nombre: string }>(
      `SELECT m.id, m.nombre FROM ${T.mall} m WHERE EXISTS (SELECT 1 FROM ${T.sucursal} s WHERE s.mall_id = m.id)`,
      []
    ),
    consultaCon<{ comuna: string }>(`SELECT DISTINCT LTRIM(RTRIM(comuna)) AS comuna FROM ${T.sucursal} WHERE comuna <> ''`, []),
  ]);
  const es = (a: string, b: string) => a.localeCompare(b, "es");
  return {
    clientes: clientes.map((c) => ({ id: num(c.id), nombre: c.nombre })).sort((a, b) => es(a.nombre, b.nombre)),
    malls: malls.map((m) => ({ id: num(m.id), nombre: m.nombre })).sort((a, b) => es(a.nombre, b.nombre)),
    comunas: [...new Set(comunas.map((c) => c.comuna))].sort(es),
  };
}

// ── Ficha ────────────────────────────────────────────────────────────────────

export interface VisitaCorta {
  fecha: string;
  folio: string;
}

export interface FichaSucursal {
  total: number;
  ultimos12: number;
  completadas: number;
  /** Las que todavía no se hacen ni se cancelaron. */
  enEspera: number;
  canceladas: number;
  proxima: VisitaCorta | null;
  ultimaHecha: VisitaCorta | null;
  problemas: number;
  problemasAbiertos: number;
  /** Los últimos 12 meses, del más viejo al actual; los meses sin visitas van en cero. */
  meses: { mes: string; completadas: number; otras: number }[];
  /** Quién ha ido (como técnico asignado), de más a menos visitas. */
  tecnicos: { nombre: string; n: number }[];
  /** Los años con visitas, del más nuevo al más viejo. */
  anios: number[];
}

function mesAtras(hoy: string, atras: number): string {
  const [a, m] = hoy.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 - atras, 1)).toISOString().slice(0, 10);
}

const EN_ESPERA = "('PROGRAMADA', 'REAGENDADA', 'EN_CURSO', 'PENDIENTE')";

export async function fichaDeSucursal(sucursalId: number, hoy: string): Promise<FichaSucursal> {
  await cancelarVisitasVencidas();
  const id: Parametro = ["id", sql.BigInt, sucursalId];
  const [cifras, meses, tecnicos, anios] = await Promise.all([
    consultaCon<{
      total: number;
      ult12: number;
      completadas: number;
      espera: number;
      canceladas: number;
      prob: number;
      abiertos: number;
      prox_fecha: string | null;
      prox_folio: string | null;
      ult_fecha: string | null;
      ult_folio: string | null;
    }>(
      `SELECT COUNT(v.id) AS total,
              SUM(CASE WHEN v.fecha_programada >= DATEADD(day, -365, @hoy) THEN 1 ELSE 0 END) AS ult12,
              SUM(CASE WHEN v.estado = 'COMPLETADA' THEN 1 ELSE 0 END) AS completadas,
              SUM(CASE WHEN v.estado IN ${EN_ESPERA} THEN 1 ELSE 0 END) AS espera,
              SUM(CASE WHEN v.estado IN ('CANCELADA', 'CANCELADA_ADMIN') THEN 1 ELSE 0 END) AS canceladas,
              (SELECT COUNT(*) FROM ${T.problema} p JOIN ${T.visita} w ON w.id = p.visita_id
                WHERE w.sucursal_id = @id AND w.activo = 1) AS prob,
              (SELECT COUNT(*) FROM ${T.problema} p JOIN ${T.visita} w ON w.id = p.visita_id
                WHERE w.sucursal_id = @id AND w.activo = 1 AND p.estado <> @cierre) AS abiertos,
              MAX(px.fecha) AS prox_fecha, MAX(px.folio) AS prox_folio, MAX(ul.fecha) AS ult_fecha, MAX(ul.folio) AS ult_folio
         FROM (SELECT 1 AS uno) x
         LEFT JOIN ${T.visita} v ON v.sucursal_id = @id AND v.activo = 1
         OUTER APPLY (SELECT TOP 1 ${F_FECHA("w.fecha_programada")} AS fecha, w.folio FROM ${T.visita} w
                       WHERE w.sucursal_id = @id AND w.activo = 1 AND w.estado IN ${EN_ESPERA}
                       ORDER BY w.fecha_programada, w.hora_programada, w.id) px
         OUTER APPLY (SELECT TOP 1 ${F_FECHA("w.fecha_programada")} AS fecha, w.folio FROM ${T.visita} w
                       WHERE w.sucursal_id = @id AND w.activo = 1 AND w.estado = 'COMPLETADA'
                       ORDER BY w.fecha_programada DESC, w.id DESC) ul`,
      [id, ["hoy", sql.Date, hoy], ["cierre", sql.VarChar(10), ESTADO_PROBLEMA_CIERRE]]
    ),
    consultaCon<{ mes: string; completadas: number; otras: number }>(
      `SELECT CONVERT(varchar(7), fecha_programada, 23) AS mes,
              SUM(CASE WHEN estado = 'COMPLETADA' THEN 1 ELSE 0 END) AS completadas,
              SUM(CASE WHEN estado = 'COMPLETADA' THEN 0 ELSE 1 END) AS otras
         FROM ${T.visita}
        WHERE sucursal_id = @id AND activo = 1 AND fecha_programada >= @desde AND fecha_programada < @hasta
        GROUP BY CONVERT(varchar(7), fecha_programada, 23)`,
      [id, ["desde", sql.Date, mesAtras(hoy, 11)], ["hasta", sql.Date, mesAtras(hoy, -1)]]
    ),
    consultaCon<{ nombre: string; n: number }>(
      `SELECT t.nombre_completo AS nombre, COUNT(*) AS n
         FROM ${T.visita} v JOIN ${T.tecnico} t ON t.id = v.tecnico_id
        WHERE v.sucursal_id = @id AND v.activo = 1
        GROUP BY t.id, t.nombre_completo
        ORDER BY COUNT(*) DESC, t.nombre_completo`,
      [id]
    ),
    consultaCon<{ anio: number }>(
      `SELECT DISTINCT YEAR(fecha_programada) AS anio FROM ${T.visita} WHERE sucursal_id = @id AND activo = 1 ORDER BY anio DESC`,
      [id]
    ),
  ]);
  const c = cifras[0];
  const porMes = new Map(meses.map((m) => [m.mes, m]));
  return {
    total: num(c?.total),
    ultimos12: num(c?.ult12),
    completadas: num(c?.completadas),
    enEspera: num(c?.espera),
    canceladas: num(c?.canceladas),
    proxima: c?.prox_fecha && c.prox_folio ? { fecha: c.prox_fecha, folio: c.prox_folio } : null,
    ultimaHecha: c?.ult_fecha && c.ult_folio ? { fecha: c.ult_fecha, folio: c.ult_folio } : null,
    problemas: num(c?.prob),
    problemasAbiertos: num(c?.abiertos),
    meses: Array.from({ length: 12 }, (_, i) => {
      const mes = mesAtras(hoy, 11 - i).slice(0, 7);
      const m = porMes.get(mes);
      return { mes, completadas: m ? num(m.completadas) : 0, otras: m ? num(m.otras) : 0 };
    }),
    tecnicos: tecnicos.map((t) => ({ nombre: t.nombre, n: num(t.n) })),
    anios: anios.map((a) => num(a.anio)),
  };
}

export interface FiltroHistorialSucursal {
  q: string;
  estado: EstadoVisita | "";
  /** 0 = todos los años. */
  anio: number;
  pagina: number;
}

export interface FilaHistorialSucursal {
  id: number;
  folio: string;
  fecha: string;
  fechaHasta: string | null;
  hora: string | null;
  tecnico: string;
  motivo: string;
  problemas: number;
  abiertos: number;
  estado: EstadoVisita;
}

export interface PaginaHistorialSucursal {
  filas: FilaHistorialSucursal[];
  /** Las que cumplen el filtro. */
  total: number;
  /** La página que de verdad se devolvió. */
  pagina: number;
}

/** renderSdHist: búsqueda por folio, técnico o motivo; estado y año. De a 15. */
export async function historialDeSucursal(sucursalId: number, f: FiltroHistorialSucursal): Promise<PaginaHistorialSucursal> {
  const params: Parametro[] = [["id", sql.BigInt, sucursalId]];
  const donde = ["v.sucursal_id = @id", "v.activo = 1"];
  if (f.estado) {
    donde.push("v.estado = @estado");
    params.push(["estado", sql.VarChar(20), f.estado]);
  }
  if (f.anio) {
    donde.push("v.fecha_programada >= @anioDesde AND v.fecha_programada < @anioHasta");
    params.push(["anioDesde", sql.Date, `${f.anio}-01-01`], ["anioHasta", sql.Date, `${f.anio + 1}-01-01`]);
  }
  const q = f.q.trim();
  if (q) {
    donde.push(`(v.folio ${CI_AI} LIKE @q OR t.nombre_completo ${CI_AI} LIKE @q OR ISNULL(cm.nombre, v.motivo_codigo) ${CI_AI} LIKE @q)`);
    params.push(["q", sql.NVarChar(200), patronBusqueda(q.slice(0, 100))]);
  }
  const desde = `FROM ${T.visita} v
       JOIN ${T.tecnico} t ON t.id = v.tecnico_id
       LEFT JOIN ${T.catalogo_motivo} cm ON cm.codigo = v.motivo_codigo
      WHERE ${donde.join(" AND ")}`;
  const [{ n }] = await consultaCon<{ n: number }>(`SELECT COUNT(*) AS n ${desde}`, params);
  const total = num(n);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA_HISTORIAL_SUCURSAL));
  const pagina = Math.min(Math.max(1, Math.floor(f.pagina) || 1), paginas);
  const filas = total
    ? await consultaCon<{
        id: number;
        folio: string;
        fecha: string;
        fecha_hasta: string | null;
        hora: string | null;
        tecnico: string | null;
        motivo: string;
        problemas: number;
        abiertos: number;
        estado: EstadoVisita;
      }>(
        `SELECT v.id, v.folio, ${F_FECHA("v.fecha_programada")} AS fecha, ${F_FECHA("v.fecha_hasta")} AS fecha_hasta,
                ${F_HORA("v.hora_programada")} AS hora, t.nombre_completo AS tecnico,
                ISNULL(cm.nombre, v.motivo_codigo) AS motivo, v.estado,
                (SELECT COUNT(*) FROM ${T.problema} p WHERE p.visita_id = v.id) AS problemas,
                (SELECT COUNT(*) FROM ${T.problema} p WHERE p.visita_id = v.id AND p.estado <> @cierre) AS abiertos
           ${desde}
          ORDER BY v.fecha_programada DESC, v.hora_programada DESC, v.id DESC
          OFFSET @salto ROWS FETCH NEXT @tam ROWS ONLY`,
        [
          ...params,
          ["cierre", sql.VarChar(10), ESTADO_PROBLEMA_CIERRE],
          ["salto", sql.Int, (pagina - 1) * POR_PAGINA_HISTORIAL_SUCURSAL],
          ["tam", sql.Int, POR_PAGINA_HISTORIAL_SUCURSAL],
        ]
      )
    : [];
  return {
    total,
    pagina,
    filas: filas.map((v) => ({
      id: num(v.id),
      folio: v.folio,
      fecha: v.fecha,
      fechaHasta: v.fecha_hasta,
      hora: v.hora,
      tecnico: v.tecnico ?? "—",
      motivo: v.motivo,
      problemas: num(v.problemas),
      abiertos: num(v.abiertos),
      estado: v.estado,
    })),
  };
}

// ── Alta masiva ──────────────────────────────────────────────────────────────

/** Una fila de la carga que no se pudo crear: cuál (desde 0) y por qué. */
export class FilaDeLoteInvalida extends Error {
  constructor(
    public readonly fila: number,
    message: string
  ) {
    super(message);
    this.name = "FilaDeLoteInvalida";
  }
}

const normal = normalizar;

/**
 * Alta masiva (#mSucMass, `POST /api/sucursales/lote` en la demo): todas en una
 * transacción. Antes de insertar revisa cada fila contra la base (marca del
 * cliente, mall, nombre y código repetidos) para decir cuál falla; si alguna
 * no sirve no se crea ninguna. Devuelve cuántas creó.
 */
export async function crearLoteDeSucursales(filas: DatosSucursalLote[]): Promise<number> {
  const creadas = await enTransaccion(async (ej) => {
    const clientes = [...new Set(filas.map((f) => f.clienteId))];
    const marcas = await ej.consulta<{ id: number; cliente_id: number }>(
      `SELECT id, cliente_id FROM ${T.marca} WHERE cliente_id IN (SELECT CAST(value AS bigint) FROM OPENJSON(@c))`,
      [["c", sql.NVarChar(sql.MAX), JSON.stringify(clientes)]]
    );
    const mallsIds = [...new Set(filas.map((f) => f.mallId).filter((x): x is number => x !== null))];
    const malls = mallsIds.length
      ? await ej.consulta<{ id: number }>(`SELECT id FROM ${T.mall} WHERE id IN (SELECT CAST(value AS bigint) FROM OPENJSON(@m))`, [
          ["m", sql.NVarChar(sql.MAX), JSON.stringify(mallsIds)],
        ])
      : [];
    const existentes = await ej.consulta<{ cliente_id: number; marca_id: number; nombre: string; codigo: string | null }>(
      `SELECT s.cliente_id, s.marca_id, s.nombre, s.codigo FROM ${T.sucursal} s WITH (UPDLOCK, HOLDLOCK)
        WHERE s.cliente_id IN (SELECT CAST(value AS bigint) FROM OPENJSON(@c))
           OR (s.codigo IS NOT NULL AND s.codigo IN (SELECT value FROM OPENJSON(@k)))`,
      [
        ["c", sql.NVarChar(sql.MAX), JSON.stringify(clientes)],
        ["k", sql.NVarChar(sql.MAX), JSON.stringify(filas.map((f) => f.codigo?.trim()).filter(Boolean))],
      ]
    );
    filas.forEach((f, i) => {
      if (!marcas.some((m) => num(m.id) === f.marcaId && num(m.cliente_id) === f.clienteId)) {
        throw new FilaDeLoteInvalida(i, "La marca elegida no es de ese cliente. Elígela de nuevo.");
      }
      if (f.mallId !== null && !malls.some((m) => num(m.id) === f.mallId)) throw new FilaDeLoteInvalida(i, "Ese mall ya no existe. Recarga la página.");
      if (existentes.some((s) => num(s.marca_id) === f.marcaId && normal(s.nombre) === normal(f.nombre))) {
        throw new FilaDeLoteInvalida(i, "Este cliente ya tiene una sucursal con ese nombre.");
      }
      const cod = f.codigo?.trim();
      if (cod && existentes.some((s) => normal(s.codigo) === normal(cod))) throw new FilaDeLoteInvalida(i, "Ese código ya lo usa otra sucursal.");
    });
    const json = JSON.stringify(
      filas.map((f) => ({
        cliente: f.clienteId,
        marca: f.marcaId,
        mall: f.mallId,
        nombre: f.nombre,
        codigo: f.codigo?.trim() || null,
        direccion: f.direccion,
        comuna: f.comuna,
        region: f.region,
      }))
    );
    return ej.ejecutar(
      `INSERT INTO ${T.sucursal} (cliente_id, marca_id, mall_id, nombre, codigo, direccion, comuna, region, activo)
       SELECT j.cliente, j.marca, j.mall, j.nombre, j.codigo, j.direccion, j.comuna, j.region, 1
         FROM OPENJSON(@filas)
              WITH (cliente bigint '$.cliente', marca bigint '$.marca', mall bigint '$.mall', nombre nvarchar(120) '$.nombre',
                    codigo varchar(20) '$.codigo', direccion nvarchar(180) '$.direccion', comuna nvarchar(80) '$.comuna',
                    region nvarchar(80) '$.region') j`,
      [["filas", sql.NVarChar(sql.MAX), json]]
    );
  });
  await sincronizarNombresDeSucursales();
  return creadas;
}
