import "server-only";
import { consultaCon, ejecutar, num, sql, F_FECHA, F_HORA, type Parametro } from "@/lib/data/sql";
import { cancelarVisitasVencidas } from "@/lib/data/vencimiento";
import { patronBusqueda } from "@/lib/ui/filtros-visitas";
import { ESTADO_PROBLEMA_CIERRE } from "@/lib/ui/estado";
import { T } from "@/lib/db/esquema";
import type { EstadoVisita } from "@/lib/types";

// Clientes (panel-operacion.html › renderClientes y renderCliente): todo lo que
// la lista y la ficha cuentan sale agregado de SQL. Nunca se traen todas las
// visitas de un cliente para contarlas en el navegador; el historial se pagina
// en el servidor, de a 15.

const CI_AI = "COLLATE Latin1_General_CI_AI";

/** Lo que la lista de clientes muestra de cada uno además de sus datos. */
export interface ResumenCliente {
  /** Sucursales activas. */
  activos: number;
  inactivos: number;
  /** Malls distintos donde tiene tiendas activas. */
  malls: number;
  /** La última visita completada (YYYY-MM-DD) o null. */
  ultimaVisita: string | null;
}

/** Locales, malls y última visita completada de todos los clientes, en una consulta. */
export async function resumenDeClientes(): Promise<Record<number, ResumenCliente>> {
  const filas = await consultaCon<{ id: number; activos: number; inactivos: number; malls: number; ultima: string | null }>(
    `SELECT c.id,
            ISNULL(s.activos, 0) AS activos, ISNULL(s.inactivos, 0) AS inactivos, ISNULL(s.malls, 0) AS malls,
            ${F_FECHA("u.ultima")} AS ultima
       FROM ${T.cliente} c
       LEFT JOIN (SELECT cliente_id,
                         SUM(CASE WHEN activo = 1 THEN 1 ELSE 0 END) AS activos,
                         SUM(CASE WHEN activo = 0 THEN 1 ELSE 0 END) AS inactivos,
                         COUNT(DISTINCT CASE WHEN activo = 1 THEN mall_id END) AS malls
                    FROM ${T.sucursal} GROUP BY cliente_id) s ON s.cliente_id = c.id
       LEFT JOIN (SELECT cliente_id, MAX(fecha_programada) AS ultima
                    FROM ${T.visita} WHERE activo = 1 AND estado = 'COMPLETADA'
                   GROUP BY cliente_id) u ON u.cliente_id = c.id`,
    []
  );
  const r: Record<number, ResumenCliente> = {};
  for (const f of filas) {
    r[num(f.id)] = { activos: num(f.activos), inactivos: num(f.inactivos), malls: num(f.malls), ultimaVisita: f.ultima };
  }
  return r;
}

export interface VisitaCorta {
  fecha: string;
  folio: string;
}

export interface TiendaDeCliente {
  id: number;
  nombre: string;
  mall: string | null;
  comuna: string;
  activo: boolean;
  /** Visitas completadas. */
  visitas: number;
  /** La última completada, YYYY-MM-DD. */
  ultima: string | null;
}

export interface MesActividad {
  /** YYYY-MM. */
  mes: string;
  completadas: number;
  otras: number;
}

/** Los agregados de la ficha del cliente: indicadores, actividad, motivos y tiendas. */
export interface FichaCliente {
  total: number;
  ultimos12: number;
  completadas: number;
  programadas: number;
  proxima: VisitaCorta | null;
  ultimaHecha: VisitaCorta | null;
  problemas: number;
  problemasAbiertos: number;
  porEstado: Partial<Record<EstadoVisita, number>>;
  /** Los últimos 12 meses, del más viejo al actual; los meses sin visitas van en cero. */
  meses: MesActividad[];
  /** Los 6 motivos más frecuentes (motivo principal de cada visita), histórico. */
  motivos: { nombre: string; n: number }[];
  /** Todas sus tiendas, ordenadas por visitas completadas y la última hecha. */
  tiendas: TiendaDeCliente[];
}

/** «2026-11» → el primer día de ese mes menos `atras` meses, como YYYY-MM-01. */
function mesAtras(hoy: string, atras: number): string {
  const [a, m] = hoy.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - atras, 1));
  return d.toISOString().slice(0, 10);
}

export async function fichaDeCliente(clienteId: number, hoy: string): Promise<FichaCliente> {
  await cancelarVisitasVencidas();
  const desde = mesAtras(hoy, 11);
  const hasta = mesAtras(hoy, -1);
  const id: Parametro = ["id", sql.BigInt, clienteId];
  const [cifras, estados, meses, motivos, tiendas] = await Promise.all([
    consultaCon<{
      total: number;
      ult12: number;
      prob: number;
      abiertos: number;
      prox_fecha: string | null;
      prox_folio: string | null;
      ult_fecha: string | null;
      ult_folio: string | null;
    }>(
      `SELECT (SELECT COUNT(*) FROM ${T.visita} v WHERE v.cliente_id = @id AND v.activo = 1) AS total,
              (SELECT COUNT(*) FROM ${T.visita} v WHERE v.cliente_id = @id AND v.activo = 1
                  AND v.fecha_programada >= DATEADD(day, -365, @hoy)) AS ult12,
              (SELECT COUNT(*) FROM ${T.problema} p JOIN ${T.visita} v ON v.id = p.visita_id
                WHERE v.cliente_id = @id AND v.activo = 1) AS prob,
              (SELECT COUNT(*) FROM ${T.problema} p JOIN ${T.visita} v ON v.id = p.visita_id
                WHERE v.cliente_id = @id AND v.activo = 1 AND p.estado <> @cierre) AS abiertos,
              px.fecha AS prox_fecha, px.folio AS prox_folio, ul.fecha AS ult_fecha, ul.folio AS ult_folio
         FROM (SELECT 1 AS uno) x
         OUTER APPLY (SELECT TOP 1 ${F_FECHA("v.fecha_programada")} AS fecha, v.folio FROM ${T.visita} v
                       WHERE v.cliente_id = @id AND v.activo = 1 AND v.estado = 'PROGRAMADA'
                       ORDER BY v.fecha_programada, v.hora_programada, v.id) px
         OUTER APPLY (SELECT TOP 1 ${F_FECHA("v.fecha_programada")} AS fecha, v.folio FROM ${T.visita} v
                       WHERE v.cliente_id = @id AND v.activo = 1 AND v.estado = 'COMPLETADA'
                       ORDER BY v.fecha_programada DESC, v.id DESC) ul`,
      [id, ["hoy", sql.Date, hoy], ["cierre", sql.VarChar(10), ESTADO_PROBLEMA_CIERRE]]
    ),
    consultaCon<{ estado: EstadoVisita; n: number }>(
      `SELECT estado, COUNT(*) AS n FROM ${T.visita} WHERE cliente_id = @id AND activo = 1 GROUP BY estado`,
      [id]
    ),
    consultaCon<{ mes: string; completadas: number; otras: number }>(
      `SELECT CONVERT(varchar(7), fecha_programada, 23) AS mes,
              SUM(CASE WHEN estado = 'COMPLETADA' THEN 1 ELSE 0 END) AS completadas,
              SUM(CASE WHEN estado = 'COMPLETADA' THEN 0 ELSE 1 END) AS otras
         FROM ${T.visita}
        WHERE cliente_id = @id AND activo = 1 AND fecha_programada >= @desde AND fecha_programada < @hasta
        GROUP BY CONVERT(varchar(7), fecha_programada, 23)`,
      [id, ["desde", sql.Date, desde], ["hasta", sql.Date, hasta]]
    ),
    consultaCon<{ nombre: string; n: number }>(
      `SELECT TOP 6 ISNULL(cm.nombre, v.motivo_codigo) AS nombre, COUNT(*) AS n
         FROM ${T.visita} v
         LEFT JOIN ${T.catalogo_motivo} cm ON cm.codigo = v.motivo_codigo
        WHERE v.cliente_id = @id AND v.activo = 1
        GROUP BY ISNULL(cm.nombre, v.motivo_codigo)
        ORDER BY COUNT(*) DESC, ISNULL(cm.nombre, v.motivo_codigo)`,
      [id]
    ),
    consultaCon<{ id: number; nombre: string; mall: string | null; comuna: string; activo: boolean; visitas: number; ultima: string | null }>(
      `SELECT s.id, s.nombre, m.nombre AS mall, s.comuna, s.activo,
              ISNULL(h.visitas, 0) AS visitas, ${F_FECHA("h.ultima")} AS ultima
         FROM ${T.sucursal} s
         LEFT JOIN ${T.mall} m ON m.id = s.mall_id
         LEFT JOIN (SELECT sucursal_id, COUNT(*) AS visitas, MAX(fecha_programada) AS ultima
                      FROM ${T.visita} WHERE cliente_id = @id AND activo = 1 AND estado = 'COMPLETADA'
                     GROUP BY sucursal_id) h ON h.sucursal_id = s.id
        WHERE s.cliente_id = @id
        ORDER BY ISNULL(h.visitas, 0) DESC, h.ultima DESC, s.nombre`,
      [id]
    ),
  ]);

  const c = cifras[0];
  const porEstado: Partial<Record<EstadoVisita, number>> = {};
  for (const e of estados) porEstado[e.estado] = num(e.n);
  const porMes = new Map(meses.map((m) => [m.mes, m]));
  const doce = Array.from({ length: 12 }, (_, i) => {
    const mes = mesAtras(hoy, 11 - i).slice(0, 7);
    const m = porMes.get(mes);
    return { mes, completadas: m ? num(m.completadas) : 0, otras: m ? num(m.otras) : 0 };
  });
  return {
    total: num(c.total),
    ultimos12: num(c.ult12),
    completadas: porEstado.COMPLETADA ?? 0,
    programadas: porEstado.PROGRAMADA ?? 0,
    proxima: c.prox_fecha && c.prox_folio ? { fecha: c.prox_fecha, folio: c.prox_folio } : null,
    ultimaHecha: c.ult_fecha && c.ult_folio ? { fecha: c.ult_fecha, folio: c.ult_folio } : null,
    problemas: num(c.prob),
    problemasAbiertos: num(c.abiertos),
    porEstado,
    meses: doce,
    motivos: motivos.map((m) => ({ nombre: m.nombre, n: num(m.n) })),
    tiendas: tiendas.map((t) => ({
      id: num(t.id),
      nombre: t.nombre,
      mall: t.mall,
      comuna: t.comuna,
      activo: Boolean(t.activo),
      visitas: num(t.visitas),
      ultima: t.ultima,
    })),
  };
}

export const POR_PAGINA_HISTORIAL = 15;

export interface FiltroHistorial {
  q: string;
  estado: EstadoVisita | "";
  pagina: number;
}

export interface FilaHistorial {
  id: number;
  folio: string;
  fecha: string;
  fechaHasta: string | null;
  hora: string | null;
  tienda: string;
  mall: string | null;
  tecnico: string;
  motivo: string;
  problemas: number;
  abiertos: number;
  estado: EstadoVisita;
}

export interface PaginaHistorial {
  filas: FilaHistorial[];
  /** Las que cumplen el filtro. */
  total: number;
  /** La página que de verdad se devolvió (se ajusta si pedían una que ya no existe). */
  pagina: number;
}

/** Una página del historial del cliente: búsqueda por folio, tienda, mall, técnico o motivo, y estado. */
export async function historialDeCliente(clienteId: number, f: FiltroHistorial): Promise<PaginaHistorial> {
  const params: Parametro[] = [["id", sql.BigInt, clienteId]];
  const donde = ["v.cliente_id = @id", "v.activo = 1"];
  if (f.estado) {
    donde.push("v.estado = @estado");
    params.push(["estado", sql.VarChar(20), f.estado]);
  }
  const q = f.q.trim();
  if (q) {
    donde.push(`(v.folio ${CI_AI} LIKE @q OR s.nombre ${CI_AI} LIKE @q OR m.nombre ${CI_AI} LIKE @q
                 OR t.nombre_completo ${CI_AI} LIKE @q OR ISNULL(cm.nombre, v.motivo_codigo) ${CI_AI} LIKE @q)`);
    params.push(["q", sql.NVarChar(200), patronBusqueda(q.slice(0, 100))]);
  }
  const desde = `FROM ${T.visita} v
       JOIN ${T.sucursal} s ON s.id = v.sucursal_id
       LEFT JOIN ${T.mall} m ON m.id = s.mall_id
       JOIN ${T.tecnico} t ON t.id = v.tecnico_id
       LEFT JOIN ${T.catalogo_motivo} cm ON cm.codigo = v.motivo_codigo
      WHERE ${donde.join(" AND ")}`;
  const [{ n }] = await consultaCon<{ n: number }>(`SELECT COUNT(*) AS n ${desde}`, params);
  const total = num(n);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA_HISTORIAL));
  const pagina = Math.min(Math.max(1, Math.floor(f.pagina) || 1), paginas);
  const filas = total
    ? await consultaCon<{
        id: number;
        folio: string;
        fecha: string;
        fecha_hasta: string | null;
        hora: string | null;
        tienda: string;
        mall: string | null;
        tecnico: string | null;
        motivo: string;
        problemas: number;
        abiertos: number;
        estado: EstadoVisita;
      }>(
        `SELECT v.id, v.folio, ${F_FECHA("v.fecha_programada")} AS fecha, ${F_FECHA("v.fecha_hasta")} AS fecha_hasta,
                ${F_HORA("v.hora_programada")} AS hora, s.nombre AS tienda, m.nombre AS mall, t.nombre_completo AS tecnico,
                ISNULL(cm.nombre, v.motivo_codigo) AS motivo, v.estado,
                (SELECT COUNT(*) FROM ${T.problema} p WHERE p.visita_id = v.id) AS problemas,
                (SELECT COUNT(*) FROM ${T.problema} p WHERE p.visita_id = v.id AND p.estado <> @cierre) AS abiertos
           ${desde}
          ORDER BY v.fecha_programada DESC, v.hora_programada DESC, v.id DESC
          OFFSET @salto ROWS FETCH NEXT @tam ROWS ONLY`,
        [
          ...params,
          ["cierre", sql.VarChar(10), ESTADO_PROBLEMA_CIERRE],
          ["salto", sql.Int, (pagina - 1) * POR_PAGINA_HISTORIAL],
          ["tam", sql.Int, POR_PAGINA_HISTORIAL],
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
      tienda: v.tienda,
      mall: v.mall,
      tecnico: v.tecnico ?? "—",
      motivo: v.motivo,
      problemas: num(v.problemas),
      abiertos: num(v.abiertos),
      estado: v.estado,
    })),
  };
}

/**
 * Quita a un contacto de la ficha del cliente: borra sus cargos con alcance en
 * el cliente o en una de sus marcas. La persona sigue existiendo (y en las
 * tiendas donde tenga cargo). Devuelve cuántos cargos se borraron.
 */
export async function quitarContactoDeCliente(contactoId: number, clienteId: number): Promise<number> {
  return ejecutar(
    `DELETE FROM ${T.contacto_cargo}
      WHERE contacto_id = @contacto
        AND ((alcance_tipo = 'CLIENTE' AND alcance_id = @cliente)
          OR (alcance_tipo = 'MARCA' AND alcance_id IN (SELECT id FROM ${T.marca} WHERE cliente_id = @cliente)))`,
    [
      ["contacto", sql.BigInt, contactoId],
      ["cliente", sql.BigInt, clienteId],
    ]
  );
}
