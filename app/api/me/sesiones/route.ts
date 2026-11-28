import { NextResponse } from "next/server";
import { crearSesion, sidActual } from "@/lib/auth";
import { auditar } from "@/lib/data/auditoria";
import { cerrarOtrasSesionesEquipo, cerrarSesionEquipo, sesionesPorEquipo } from "@/lib/data/sesiones";
import { getUsuarioPorId, revocarSesiones } from "@/lib/data/usuarios";
import { log } from "@/lib/log";
import { FORMA_SID } from "@/lib/session";
import { SIN_CACHE, SIN_SESION, listaSesiones, sesionDelPanel } from "@/lib/cuenta-servidor";

// «Mi cuenta» › Dónde tienes la sesión abierta.
//   GET                      las sesiones abiertas de la cuenta
//   DELETE ?id=<sid>         cierra la de un equipo (no la de este)
//   DELETE                   cierra todas menos la de este equipo
// Con SESIONES_POR_EQUIPO apagado solo se conoce este equipo; «cerrar en los
// demás» igual funciona: sube la versión de sesión y le firma una nueva a este.

export const dynamic = "force-dynamic";

export async function GET() {
  const sesion = await sesionDelPanel();
  if (!sesion) return SIN_SESION();
  try {
    return NextResponse.json({ ok: true, ...(await listaSesiones(sesion)) }, { headers: SIN_CACHE });
  } catch (err) {
    log.error("me.sesiones", { err });
    return NextResponse.json({ ok: false, error: "No se pudieron leer tus sesiones." }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  const sesion = await sesionDelPanel();
  if (!sesion) return SIN_SESION();
  const id = new URL(req.url).searchParams.get("id");
  const actual = await sidActual();
  try {
    if (id) {
      if (!sesionesPorEquipo() || !FORMA_SID.test(id)) return NextResponse.json({ ok: false, error: "Esa sesión ya no existe." }, { status: 404 });
      if (id === actual) return NextResponse.json({ ok: false, error: "Para cerrar esta sesión usa «Cerrar sesión» en el menú." }, { status: 400 });
      const cerrada = await cerrarSesionEquipo(sesion.usuario.id, id);
      if (!cerrada) return NextResponse.json({ ok: false, error: "Esa sesión ya estaba cerrada." }, { status: 404 });
      await auditar(sesion, { accion: "sesion.cerrar", entidad: "usuario", entidadId: sesion.usuario.id });
      return NextResponse.json({ ok: true, cerradas: 1, ...(await listaSesiones(sesion)) }, { headers: SIN_CACHE });
    }
    let cerradas = 0;
    if (sesionesPorEquipo()) cerradas = await cerrarOtrasSesionesEquipo(sesion.usuario.id, actual);
    // Los tokens de antes (sin equipo) solo mueren subiendo la versión; este equipo recibe uno nuevo.
    await revocarSesiones(sesion.usuario.id);
    const registro = await getUsuarioPorId(sesion.usuario.id);
    if (registro) await crearSesion(sesion.usuario.id, registro.sesionVersion, sesion.modo);
    await auditar(sesion, { accion: "sesion.cerrar", entidad: "usuario", entidadId: sesion.usuario.id, detalle: { otras: true } });
    return NextResponse.json({ ok: true, cerradas, ...(await listaSesiones(sesion)) }, { headers: SIN_CACHE });
  } catch (err) {
    log.error("me.sesiones.cerrar", { err });
    return NextResponse.json({ ok: false, error: "No se pudo cerrar la sesión. Inténtalo otra vez en un momento." }, { status: 503 });
  }
}
