import { NextResponse } from "next/server";
import { auditar } from "@/lib/data/auditoria";
import { getPerfil, guardarFotoPropia, quitarFotoPropia } from "@/lib/data/cuenta";
import { dimensionesImagen, mimeDeImagen } from "@/lib/imagen";
import { log } from "@/lib/log";
import { urlFotoUsuario } from "@/lib/ui/cuenta";
import { SIN_CACHE, SIN_SESION, sesionDelPanel } from "@/lib/cuenta-servidor";
import { FOTO_LADO, FOTO_MAX_BYTES, MENSAJE } from "@/lib/contratos/cuenta";

// «Mi cuenta» › foto. PUT recibe la imagen en el cuerpo (JPG, PNG o WebP, hasta
// 2 MB), ya recortada al cuadrado de 256 px por el navegador; el servidor mira
// los bytes —no lo que declara el cliente— y el tamaño de verdad. DELETE la quita.

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const sesion = await sesionDelPanel();
  if (!sesion) return SIN_SESION();
  const declarado = Number(req.headers.get("content-length") ?? "0");
  if (declarado > FOTO_MAX_BYTES) return NextResponse.json({ ok: false, error: MENSAJE.fotoPeso }, { status: 413 });

  let bytes: Buffer;
  try {
    bytes = Buffer.from(await req.arrayBuffer());
  } catch {
    return NextResponse.json({ ok: false, error: MENSAJE.fotoLeer }, { status: 400 });
  }
  if (bytes.length > FOTO_MAX_BYTES) return NextResponse.json({ ok: false, error: MENSAJE.fotoPeso }, { status: 413 });
  const mime = mimeDeImagen(bytes);
  if (!mime) return NextResponse.json({ ok: false, error: MENSAJE.fotoTipo }, { status: 415 });
  const dim = dimensionesImagen(bytes);
  if (!dim) return NextResponse.json({ ok: false, error: MENSAJE.fotoLeer }, { status: 400 });
  if (dim.ancho !== FOTO_LADO || dim.alto !== FOTO_LADO) {
    return NextResponse.json({ ok: false, error: `La foto tiene que venir recortada a ${FOTO_LADO} × ${FOTO_LADO} px.` }, { status: 400 });
  }

  try {
    await guardarFotoPropia(sesion.usuario.id, mime, bytes);
    await auditar(sesion, { accion: "cuenta.foto", entidad: "usuario", entidadId: sesion.usuario.id });
    const perfil = await getPerfil(sesion.usuario.id);
    return NextResponse.json({ ok: true, foto: urlFotoUsuario(sesion.usuario.id, perfil?.fotoVersion ?? null) }, { headers: SIN_CACHE });
  } catch (err) {
    log.error("me.foto", { err, usuarioId: sesion.usuario.id });
    return NextResponse.json({ ok: false, error: "No se pudo guardar la foto. Inténtalo otra vez en un momento." }, { status: 503 });
  }
}

export async function DELETE() {
  const sesion = await sesionDelPanel();
  if (!sesion) return SIN_SESION();
  try {
    await quitarFotoPropia(sesion.usuario.id);
    await auditar(sesion, { accion: "cuenta.foto", entidad: "usuario", entidadId: sesion.usuario.id, detalle: { quitada: true } });
  } catch (err) {
    log.error("me.foto.quitar", { err, usuarioId: sesion.usuario.id });
    return NextResponse.json({ ok: false, error: "No se pudo quitar la foto. Inténtalo otra vez en un momento." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, foto: null }, { headers: SIN_CACHE });
}
