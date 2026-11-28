import "server-only";
import { randomBytes } from "node:crypto";
import { consultaCon, ejecutar, F_TS, sql } from "@/lib/data/sql";
import { T } from "@/lib/db/esquema";
import { VIGENCIA_SESION } from "@/lib/session";

// Sesiones por equipo — $(ESQUEMA).usuario_sesion (migración 050).
//
// Solo se usan con SESIONES_POR_EQUIPO=1. Apagado, cada cuenta tiene una sola
// versión de sesión (usuario.sesion_version) y cerrar «en los demás equipos»
// sube esa versión, como siempre.
//
// Encendido, cada inicio de sesión abre una fila y su id va firmado en el
// token (`sid`). lib/auth.leerSesion rechaza el token si su fila se cerró, así
// que se puede cerrar un equipo sin tocar los otros.

/** ¿Están encendidas las sesiones por equipo? Toca el inicio de sesión: se decide por entorno. */
export function sesionesPorEquipo(): boolean {
  return process.env.SESIONES_POR_EQUIPO?.trim() === "1";
}

export interface SesionEquipo {
  id: string;
  agente: string | null;
  ciudad: string | null;
  creadaEn: string;
  vistaEn: string;
}

/** Abre la sesión de un equipo y devuelve su id. Limpia de paso lo que ya no sirve de esa cuenta. */
export async function abrirSesionEquipo(
  usuarioId: number,
  datos: { agente: string | null; ip: string | null; ciudad: string | null }
): Promise<string> {
  const id = randomBytes(16).toString("hex");
  await ejecutar(
    `DELETE FROM ${T.usuario_sesion}
      WHERE usuario_id = @u
        AND (cerrada_en IS NOT NULL OR vista_en < DATEADD(day, -30, SYSDATETIME()));
     INSERT INTO ${T.usuario_sesion} (id, usuario_id, agente, ip, ciudad) VALUES (@id, @u, @agente, @ip, @ciudad);`,
    [
      ["id", sql.Char(32), id],
      ["u", sql.BigInt, usuarioId],
      ["agente", sql.NVarChar(300), datos.agente ? datos.agente.slice(0, 300) : null],
      ["ip", sql.VarChar(45), datos.ip],
      ["ciudad", sql.NVarChar(80), datos.ciudad ? datos.ciudad.slice(0, 80) : null],
    ]
  );
  return id;
}

/**
 * ¿Sigue abierta la sesión de este equipo? De paso anota su última actividad:
 * `inactivoSeg` es cuánto hace que se renovó el token (la campanita no lo
 * renueva, así que tenerla abierta no cuenta como actividad).
 */
export async function sesionEquipoAbierta(sid: string, usuarioId: number, inactivoSeg: number): Promise<boolean> {
  const filas = await consultaCon<{ abierta: number }>(
    `UPDATE ${T.usuario_sesion}
        SET vista_en = DATEADD(second, -@inactivo, SYSDATETIME())
      WHERE id = @id AND usuario_id = @u AND cerrada_en IS NULL
        AND vista_en < DATEADD(second, -@inactivo - 30, SYSDATETIME());
     SELECT CASE WHEN cerrada_en IS NULL THEN 1 ELSE 0 END AS abierta
       FROM ${T.usuario_sesion} WHERE id = @id AND usuario_id = @u;`,
    [
      ["id", sql.Char(32), sid],
      ["u", sql.BigInt, usuarioId],
      ["inactivo", sql.Int, Math.max(0, Math.round(inactivoSeg))],
    ]
  );
  return filas[0]?.abierta === 1;
}

/**
 * Las sesiones abiertas de la cuenta, la más reciente primero. Las que pasaron
 * más de VIGENCIA_SESION sin actividad ya vencieron solas: no se listan.
 */
export async function listarSesionesEquipo(usuarioId: number): Promise<SesionEquipo[]> {
  return consultaCon<SesionEquipo>(
    `SELECT id, agente, ciudad, ${F_TS("creada_en")} AS creadaEn, ${F_TS("vista_en")} AS vistaEn
       FROM ${T.usuario_sesion}
      WHERE usuario_id = @u AND cerrada_en IS NULL
        AND vista_en >= DATEADD(second, -${VIGENCIA_SESION}, SYSDATETIME())
      ORDER BY vista_en DESC`,
    [["u", sql.BigInt, usuarioId]]
  );
}

/** Cierra la sesión de un equipo de la cuenta. Devuelve si había una abierta con ese id. */
export async function cerrarSesionEquipo(usuarioId: number, sid: string): Promise<boolean> {
  const n = await ejecutar(
    `UPDATE ${T.usuario_sesion} SET cerrada_en = SYSDATETIME()
      WHERE id = @id AND usuario_id = @u AND cerrada_en IS NULL`,
    [
      ["id", sql.Char(32), sid],
      ["u", sql.BigInt, usuarioId],
    ]
  );
  return n > 0;
}

/** Cierra todas las sesiones de la cuenta salvo la de este equipo. Devuelve cuántas cerró. */
export async function cerrarOtrasSesionesEquipo(usuarioId: number, salvo: string | null): Promise<number> {
  return ejecutar(
    `UPDATE ${T.usuario_sesion} SET cerrada_en = SYSDATETIME()
      WHERE usuario_id = @u AND cerrada_en IS NULL AND (@salvo IS NULL OR id <> @salvo)
        AND vista_en >= DATEADD(second, -${VIGENCIA_SESION}, SYSDATETIME())`,
    [
      ["u", sql.BigInt, usuarioId],
      ["salvo", sql.Char(32), salvo],
    ]
  );
}
