import "server-only";
import { consultaCon, num, sql, F_FECHA, F_HORA, type Parametro } from "@/lib/data/sql";
import { cancelarVisitasVencidas } from "@/lib/data/vencimiento";
import { patronBusqueda } from "@/lib/ui/filtros-visitas";
import { ESTADO_PROBLEMA_CIERRE } from "@/lib/ui/estado";
import { T } from "@/lib/db/esquema";
import type { EstadoVisita } from "@/lib/types";
import type { MesActividad, VisitaCorta } from "@/lib/data/clientes-ficha";

// Malls (panel-operacion.html › renderMalls, renderMall y renderMdHist): lo que
// la lista y la ficha cuentan sale agregado de SQL. Las visitas de un mall son
// las de las sucursales que hoy están en él. El historial se pagina en el
// servidor, de a 15.

const CI_AI = "COLLATE Latin1_General_CI_AI";

/** Visitas completadas de las tiendas de cada mall: las de las activas y las de todas. */
export interface VisitasDeMall {
  /** De sus tiendas activas: lo que dice la fila («N visitas hechas»). */
  activas: number;
  /** De todas sus tiendas: el orden «Más visitas». */
  todas: number;
}

export async function visitasPorMall(): Promise<Record<number, VisitasDeMall>> {
  const filas = await consultaCon<{ mall_id: number; activas: number; todas: number }>(
    `SELECT s.mall_id, SUM(CASE WHEN s.activo = 1 THEN 1 ELSE 0 END) AS activas, COUNT(*) AS todas
       FROM ${T.visita} v
       JOIN ${T.sucursal} s ON s.id = v.sucursal_id
      WHERE v.activo = 1 AND v.estado = 'COMPLETADA' AND s.mall_id IS NOT NULL
      GROUP BY s.mall_id`,
    []
  );
  const r: Record<number, VisitasDeMall> = {};
  for (const f of filas) r[num(f.mall_id)] = { activas: num(f.activas), todas: num(f.todas) };
  return r;
}

export interface TiendaDeMall {
  id: number;
  nombre: string;
  clienteId: number;
  cliente: string;
  marca: string;
  codigo: string | null;
  activo: boolean;
  /** Visitas completadas. */
  visitas: number;
  /** La última completada, YYYY-MM-DD. */
  ultima: string | null;
}

export interface ClienteDeMall {
  id: number;
  nombre: string;
  /** Sus tiendas activas en el mall. */
  tiendas: number;
  /** Todas sus visitas en el mall. */
  visitas: number;
}

export interface FichaMall {
  total: number;
  ultimos12: number;
  completadas: number;
  programadas: number;
  proxima: VisitaCorta | null;
  ultimaHecha: VisitaCorta | null;
  problemas: number;
  problemasAbiertos: number;
  /** Los últimos 12 meses, del más viejo al actual; los meses sin visitas van en cero. */
  meses: MesActividad[];
  /** Por visitas completadas, de más a menos. */
  tiendas: TiendaDeMall[];
  /** Por visitas en el mall y tiendas activas, de más a menos. */
  clientes: ClienteDeMall[];
}

function mesAtras(hoy: string, atras: number): string {
  const [a, m] = hoy.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 - atras, 1)).toISOString().slice(0, 10);
}

/** Las visitas del mall: las de sus tiendas de hoy. */
const VISITAS_DEL_MALL = (alias = "v") => `${alias}.activo = 1 AND ${alias}.sucursal_id IN (SELECT id FROM ${T.sucursal} WHERE mall_id = @id)`;

export async function fichaDeMall(mallId: number, hoy: string): Promise<FichaMall> {
  await cancelarVisitasVencidas();
  const id: Parametro = ["id", sql.BigInt, mallId];
  const [cifras, meses, tiendas, porCliente] = await Promise.all([
    consultaCon<{
      total: number;
      ult12: number;
      completadas: number;
      programadas: number;
      prob: number;
      abiertos: number;
      prox_fecha: string | null;
      prox_folio: string | null;
      ult_fecha: string | null;
      ult_folio: string | null;
    }>(
      `SELECT (SELECT COUNT(*) FROM ${T.visita} v WHERE ${VISITAS_DEL_MALL()}) AS total,
              (SELECT COUNT(*) FROM ${T.visita} v WHERE ${VISITAS_DEL_MALL()} AND v.fecha_programada >= DATEADD(day, -365, @hoy)) AS ult12,
              (SELECT COUNT(*) FROM ${T.visita} v WHERE ${VISITAS_DEL_MALL()} AND v.estado = 'COMPLETADA') AS completadas,
              (SELECT COUNT(*) FROM ${T.visita} v WHERE ${VISITAS_DEL_MALL()} AND v.estado = 'PROGRAMADA') AS programadas,
              (SELECT COUNT(*) FROM ${T.problema} p JOIN ${T.visita} v ON v.id = p.visita_id WHERE ${VISITAS_DEL_MALL()}) AS prob,
              (SELECT COUNT(*) FROM ${T.problema} p JOIN ${T.visita} v ON v.id = p.visita_id
                WHERE ${VISITAS_DEL_MALL()} AND p.estado <> @cierre) AS abiertos,
              px.fecha AS prox_fecha, px.folio AS prox_folio, ul.fecha AS ult_fecha, ul.folio AS ult_folio
         FROM (SELECT 1 AS uno) x
         OUTER APPLY (SELECT TOP 1 ${F_FECHA("v.fecha_programada")} AS fecha, v.folio FROM ${T.visita} v
                       WHERE ${VISITAS_DEL_MALL()} AND v.estado = 'PROGRAMADA'
                       ORDER BY v.fecha_programada, v.hora_programada, v.id) px
         OUTER APPLY (SELECT TOP 1 ${F_FECHA("v.fecha_programada")} AS fecha, v.folio FROM ${T.visita} v
                       WHERE ${VISITAS_DEL_MALL()} AND v.estado = 'COMPLETADA'
                       ORDER BY v.fecha_programada DESC, v.id DESC) ul`,
      [id, ["hoy", sql.Date, hoy], ["cierre", sql.VarChar(10), ESTADO_PROBLEMA_CIERRE]]
    ),
    consultaCon<{ mes: string; completadas: number; otras: number }>(
      `SELECT CONVERT(varchar(7), v.fecha_programada, 23) AS mes,
              SUM(CASE WHEN v.estado = 'COMPLETADA' THEN 1 ELSE 0 END) AS completadas,
              SUM(CASE WHEN v.estado = 'COMPLETADA' THEN 0 ELSE 1 END) AS otras
         FROM ${T.visita} v
        WHERE ${VISITAS_DEL_MALL()} AND v.fecha_programada >= @desde AND v.fecha_programada < @hasta
        GROUP BY CONVERT(varchar(7), v.fecha_programada, 23)`,
      [id, ["desde", sql.Date, mesAtras(hoy, 11)], ["hasta", sql.Date, mesAtras(hoy, -1)]]
    ),
    consultaCon<{
      id: number;
      nombre: string;
      cliente_id: number;
      cliente: string;
      marca: string;
      codigo: string | null;
      activo: boolean;
      visitas: number;
      ultima: string | null;
    }>(
      `SELECT s.id, s.nombre, s.cliente_id, c.nombre_fantasia AS cliente, mk.nombre AS marca, s.codigo, s.activo,
              ISNULL(h.visitas, 0) AS visitas, ${F_FECHA("h.ultima")} AS ultima
         FROM ${T.sucursal} s
         JOIN ${T.cliente} c ON c.id = s.cliente_id
         JOIN ${T.marca} mk ON mk.id = s.marca_id
         LEFT JOIN (SELECT sucursal_id, COUNT(*) AS visitas, MAX(fecha_programada) AS ultima
                      FROM ${T.visita} v
                     WHERE ${VISITAS_DEL_MALL()} AND v.estado = 'COMPLETADA'
                     GROUP BY sucursal_id) h ON h.sucursal_id = s.id
        WHERE s.mall_id = @id
        ORDER BY ISNULL(h.visitas, 0) DESC, h.ultima DESC, s.nombre`,
      [id]
    ),
    consultaCon<{ cliente_id: number; n: number }>(
      `SELECT s.cliente_id, COUNT(*) AS n
         FROM ${T.visita} v JOIN ${T.sucursal} s ON s.id = v.sucursal_id
        WHERE ${VISITAS_DEL_MALL()}
        GROUP BY s.cliente_id`,
      [id]
    ),
  ]);

  const c = cifras[0];
  const porMes = new Map(meses.map((m) => [m.mes, m]));
  const doce = Array.from({ length: 12 }, (_, i) => {
    const mes = mesAtras(hoy, 11 - i).slice(0, 7);
    const m = porMes.get(mes);
    return { mes, completadas: m ? num(m.completadas) : 0, otras: m ? num(m.otras) : 0 };
  });
  const lista = tiendas.map((t) => ({
    id: num(t.id),
    nombre: t.nombre,
    clienteId: num(t.cliente_id),
    cliente: t.cliente,
    marca: t.marca,
    codigo: t.codigo,
    activo: Boolean(t.activo),
    visitas: num(t.visitas),
    ultima: t.ultima,
  }));
  const visitasCli = new Map(porCliente.map((x) => [num(x.cliente_id), num(x.n)]));
  const clientes = new Map<number, ClienteDeMall>();
  for (const t of lista) {
    const x = clientes.get(t.clienteId) ?? { id: t.clienteId, nombre: t.cliente, tiendas: 0, visitas: visitasCli.get(t.clienteId) ?? 0 };
    if (t.activo) x.tiendas++;
    clientes.set(t.clienteId, x);
  }
  return {
    total: num(c.total),
    ultimos12: num(c.ult12),
    completadas: num(c.completadas),
    programadas: num(c.programadas),
    proxima: c.prox_fecha && c.prox_folio ? { fecha: c.prox_fecha, folio: c.prox_folio } : null,
    ultimaHecha: c.ult_fecha && c.ult_folio ? { fecha: c.ult_fecha, folio: c.ult_folio } : null,
    problemas: num(c.prob),
    problemasAbiertos: num(c.abiertos),
    meses: doce,
    tiendas: lista,
    clientes: [...clientes.values()].sort((a, b) => b.visitas - a.visitas || b.tiendas - a.tiendas || a.nombre.localeCompare(b.nombre, "es")),
  };
}

export const POR_PAGINA_HISTORIAL_MALL = 15;

export interface FiltroHistorialMall {
  q: string;
  estado: EstadoVisita | "";
  /** 0 = todos los clientes. */
  clienteId: number;
  pagina: number;
}

export interface FilaHistorialMall {
  id: number;
  folio: string;
  fecha: string;
  hora: string | null;
  tienda: string;
  cliente: string;
  tecnico: string;
  motivo: string;
  estado: EstadoVisita;
}

export interface PaginaHistorialMall {
  filas: FilaHistorialMall[];
  /** Las que cumplen el filtro. */
  total: number;
  /** Todas las del mall, sin filtro: para «N de M». */
  todas: number;
  /** La página que de verdad se devolvió (se ajusta si pedían una que ya no existe). */
  pagina: number;
}

/** Una página del historial del mall: búsqueda por folio, tienda, cliente, técnico o motivo; estado y cliente. */
export async function historialDeMall(mallId: number, f: FiltroHistorialMall): Promise<PaginaHistorialMall> {
  const params: Parametro[] = [["id", sql.BigInt, mallId]];
  const donde = [VISITAS_DEL_MALL()];
  if (f.estado) {
    donde.push("v.estado = @estado");
    params.push(["estado", sql.VarChar(20), f.estado]);
  }
  if (f.clienteId) {
    donde.push("s.cliente_id = @cliente");
    params.push(["cliente", sql.BigInt, f.clienteId]);
  }
  const q = f.q.trim();
  if (q) {
    donde.push(`(v.folio ${CI_AI} LIKE @q OR s.nombre ${CI_AI} LIKE @q OR c.nombre_fantasia ${CI_AI} LIKE @q
                 OR t.nombre_completo ${CI_AI} LIKE @q OR ISNULL(cm.nombre, v.motivo_codigo) ${CI_AI} LIKE @q)`);
    params.push(["q", sql.NVarChar(200), patronBusqueda(q.slice(0, 100))]);
  }
  const desde = `FROM ${T.visita} v
       JOIN ${T.sucursal} s ON s.id = v.sucursal_id
       JOIN ${T.cliente} c ON c.id = s.cliente_id
       LEFT JOIN ${T.tecnico} t ON t.id = v.tecnico_id
       LEFT JOIN ${T.catalogo_motivo} cm ON cm.codigo = v.motivo_codigo`;
  const [{ n, todas }] = await consultaCon<{ n: number; todas: number }>(
    `SELECT (SELECT COUNT(*) ${desde} WHERE ${donde.join(" AND ")}) AS n,
            (SELECT COUNT(*) FROM ${T.visita} v WHERE ${VISITAS_DEL_MALL()}) AS todas`,
    params
  );
  const total = num(n);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA_HISTORIAL_MALL));
  const pagina = Math.min(Math.max(1, Math.floor(f.pagina) || 1), paginas);
  const filas = total
    ? await consultaCon<{
        id: number;
        folio: string;
        fecha: string;
        hora: string | null;
        tienda: string;
        cliente: string;
        tecnico: string | null;
        motivo: string;
        estado: EstadoVisita;
      }>(
        `SELECT v.id, v.folio, ${F_FECHA("v.fecha_programada")} AS fecha, ${F_HORA("v.hora_programada")} AS hora,
                s.nombre AS tienda, c.nombre_fantasia AS cliente, t.nombre_completo AS tecnico,
                ISNULL(cm.nombre, v.motivo_codigo) AS motivo, v.estado
           ${desde}
          WHERE ${donde.join(" AND ")}
          ORDER BY v.fecha_programada DESC, v.hora_programada DESC, v.id DESC
          OFFSET @salto ROWS FETCH NEXT @tam ROWS ONLY`,
        [...params, ["salto", sql.Int, (pagina - 1) * POR_PAGINA_HISTORIAL_MALL], ["tam", sql.Int, POR_PAGINA_HISTORIAL_MALL]]
      )
    : [];
  return {
    total,
    todas: num(todas),
    pagina,
    filas: filas.map((v) => ({
      id: num(v.id),
      folio: v.folio,
      fecha: v.fecha,
      hora: v.hora,
      tienda: v.tienda,
      cliente: v.cliente,
      tecnico: v.tecnico ?? "—",
      motivo: v.motivo,
      estado: v.estado,
    })),
  };
}
