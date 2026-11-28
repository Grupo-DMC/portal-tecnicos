import { NextResponse } from "next/server";
import { auditar } from "@/lib/data/auditoria";
import { correoEnUso, getPerfil, guardarDatosPropios } from "@/lib/data/cuenta";
import { log } from "@/lib/log";
import {
  MENSAJE_BLOQUEO,
  SIN_CACHE,
  SIN_SESION,
  claveActualCorrecta,
  cuerpoJson,
  datosCuenta,
  sesionDelPanel,
  texto,
} from "@/lib/cuenta-servidor";
import { MENSAJE, telefonoLegible, telefonoParaGuardar, validarDatosCuenta } from "@/lib/contratos/cuenta";

// «Mi cuenta» › Datos. GET: lo que muestra la pantalla. PATCH: nombre, correo y
// teléfono. Cambiar el correo (con lo que se entra) pide la contraseña actual.

export const dynamic = "force-dynamic";

export async function GET() {
  const sesion = await sesionDelPanel();
  if (!sesion) return SIN_SESION();
  const datos = await datosCuenta(sesion).catch((err) => {
    log.error("me.leer", { err });
    return null;
  });
  if (!datos) return NextResponse.json({ ok: false, error: "No se pudo leer tu cuenta." }, { status: 503 });
  return NextResponse.json({ ok: true, cuenta: datos }, { headers: SIN_CACHE });
}

export async function PATCH(req: Request) {
  const sesion = await sesionDelPanel();
  if (!sesion) return SIN_SESION();
  const cuerpo = await cuerpoJson(req);
  if (!cuerpo) return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });

  const nombre = texto(cuerpo.nombre, 200).trim();
  const email = texto(cuerpo.email, 200).trim().toLowerCase();
  const telefono = texto(cuerpo.telefono, 40).trim();
  const actual = texto(cuerpo.actual, 256);

  const errores = validarDatosCuenta({ nombre, email, telefono });
  if (nombre.length > 120) errores.nombre = "El nombre es demasiado largo (máximo 120 caracteres).";
  if (Object.keys(errores).length) return NextResponse.json({ ok: false, errores }, { status: 400 });

  try {
    const perfil = await getPerfil(sesion.usuario.id);
    if (!perfil) return SIN_SESION();
    const cambiaCorreo = email !== perfil.email;
    if (cambiaCorreo) {
      if (await correoEnUso(email, sesion.usuario.id)) {
        return NextResponse.json({ ok: false, errores: { email: "Ese correo ya lo usa otra cuenta." } }, { status: 409 });
      }
      // El correo es con lo que se entra: cambiarlo pide la contraseña actual.
      if (!actual) return NextResponse.json({ ok: false, pideClave: true }, { status: 403 });
      const clave = await claveActualCorrecta(sesion, actual);
      if (clave === "bloqueada") return NextResponse.json({ ok: false, errores: { actual: MENSAJE_BLOQUEO } }, { status: 429 });
      if (clave === "mala") return NextResponse.json({ ok: false, errores: { actual: MENSAJE.claveActual } }, { status: 403 });
    }
    // Un teléfono de antes con otra forma se conserva si no se tocó.
    const telGuardado =
      telefono.replace(/\s/g, "") === telefonoLegible(perfil.telefono).replace(/\s/g, "") ? perfil.telefono : telefonoParaGuardar(telefono);
    await guardarDatosPropios(sesion.usuario.id, { nombre, telefono: telGuardado, email });
    await auditar(sesion, {
      accion: "cuenta.editar",
      entidad: "usuario",
      entidadId: sesion.usuario.id,
      ...(cambiaCorreo ? { detalle: { correoAnterior: perfil.email } } : {}),
    });
    const sesionNueva = { ...sesion, usuario: { ...sesion.usuario, email } };
    return NextResponse.json({ ok: true, cuenta: await datosCuenta(sesionNueva), correoCambio: cambiaCorreo }, { headers: SIN_CACHE });
  } catch (err) {
    log.error("me.guardar", { err, usuarioId: sesion.usuario.id });
    return NextResponse.json({ ok: false, error: "No se pudieron guardar los datos. Inténtalo otra vez en un momento." }, { status: 503 });
  }
}
