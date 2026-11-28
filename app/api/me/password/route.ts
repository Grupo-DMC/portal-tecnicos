import { NextResponse } from "next/server";
import { crearSesion, sidActual } from "@/lib/auth";
import { auditar } from "@/lib/data/auditoria";
import { cerrarOtrasSesionesEquipo, sesionesPorEquipo } from "@/lib/data/sesiones";
import { cambiarPasswordPropia } from "@/lib/data/usuarios";
import { log } from "@/lib/log";
import { validarPasswordNueva } from "@/lib/password";
import { MENSAJE_BLOQUEO, SIN_CACHE, SIN_SESION, claveActualCorrecta, cuerpoJson, sesionDelPanel, texto } from "@/lib/cuenta-servidor";
import { MENSAJE, reglasClave } from "@/lib/contratos/cuenta";

// «Mi cuenta» › Contraseña. El servidor valida la actual (con el freno del login),
// cierra las sesiones de los demás equipos y le firma a este una con la versión
// nueva, para no echarlo. Nunca devuelve ni guarda la contraseña en claro.

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sesion = await sesionDelPanel();
  if (!sesion) return SIN_SESION();
  const cuerpo = await cuerpoJson(req);
  if (!cuerpo) return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });

  // Las contraseñas no se recortan: se guardan tal como se escribieron.
  const actual = texto(cuerpo.actual, 256);
  const nueva = texto(cuerpo.nueva, 256);
  const repetida = texto(cuerpo.repetida, 256);
  if (!actual) return NextResponse.json({ ok: false, errores: { actual: "Escribe tu contraseña actual." } }, { status: 400 });
  const falla = reglasClave(actual, nueva, repetida, sesion.usuario.email).find(([ok]) => !ok);
  if (falla) return NextResponse.json({ ok: false, errores: { nueva: `Falta: ${falla[1].toLowerCase()}.` } }, { status: 400 });
  const insegura = validarPasswordNueva(nueva, sesion.usuario.email);
  if (insegura) return NextResponse.json({ ok: false, errores: { nueva: insegura } }, { status: 400 });

  try {
    const clave = await claveActualCorrecta(sesion, actual);
    if (clave === "bloqueada") return NextResponse.json({ ok: false, errores: { actual: MENSAJE_BLOQUEO } }, { status: 429 });
    if (clave === "mala") return NextResponse.json({ ok: false, errores: { actual: MENSAJE.claveActual } }, { status: 403 });
    const version = await cambiarPasswordPropia(sesion.usuario.id, nueva);
    if (version === null) {
      return NextResponse.json({ ok: false, errores: { nueva: "La contraseña nueva tiene que ser distinta de la actual." } }, { status: 400 });
    }
    // La versión nueva ya dejó sin valor los demás tokens; las filas de sus equipos se cierran también.
    if (sesionesPorEquipo()) await cerrarOtrasSesionesEquipo(sesion.usuario.id, await sidActual());
    await crearSesion(sesion.usuario.id, version, sesion.modo);
    await auditar(sesion, { accion: "password.cambio", entidad: "usuario", entidadId: sesion.usuario.id });
  } catch (err) {
    log.error("me.password", { err, usuarioId: sesion.usuario.id });
    return NextResponse.json({ ok: false, error: "No se pudo cambiar la contraseña. Inténtalo otra vez en un momento." }, { status: 503 });
  }
  return NextResponse.json({ ok: true }, { headers: SIN_CACHE });
}
