import { NextResponse } from "next/server";
import { log } from "@/lib/log";
import { guardarActaAction } from "@/app/actions/visitas";
import { editarActaTecnicoAction } from "@/app/actions/ediciones";
import type { ActaEntrada, EdicionActaEntrada, FotoActa } from "@/lib/contratos/acta";

// El acta del técnico (tfCommit de panel-operacion.html), en multipart:
//
//   POST  cierra el acta:   «datos» (ActaEntrada sin las imágenes) + foto0…fotoN + firma
//   PUT   la corrige:       «datos» (EdicionActaEntrada sin las imágenes) + foto0…fotoN + firma (si volvió a firmar)
//
// «datos.fotos» (o «datos.fotosNuevas») lleva, en orden, la etiqueta y si es
// interna de cada foto; el archivo va en fotoK. Los videos NO viajan acá: en
// Vercel el cuerpo se corta en 4,5 MB y un minuto en 720p pesa unos 11 MB, así
// que cada clip se sube antes, por partes (app/actions/videos), y el acta solo
// manda sus ids. Las reglas (sesión, reserva, secciones obligatorias, plazo de
// corrección) son las mismas de las acciones: esta ruta solo arma la entrada.

export const dynamic = "force-dynamic";

const MAX_IMAGEN = 12 * 1024 * 1024;

async function comoDataUrl(f: FormDataEntryValue | null): Promise<string | null> {
  if (!f || typeof f === "string") return null;
  if (f.size > MAX_IMAGEN || !/^image\/(png|jpeg|webp)$/.test(f.type)) return null;
  const b64 = Buffer.from(await f.arrayBuffer()).toString("base64");
  return `data:${f.type};base64,${b64}`;
}

async function leer(req: Request, folio: string) {
  const form = await req.formData();
  const crudo = form.get("datos");
  if (typeof crudo !== "string") return null;
  let datos: Record<string, unknown>;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return null;
  }
  const meta = (Array.isArray(datos.fotos) ? datos.fotos : Array.isArray(datos.fotosNuevas) ? datos.fotosNuevas : []) as {
    etiqueta?: string | null;
    interno?: boolean;
  }[];
  const fotos: FotoActa[] = [];
  for (let i = 0; i < meta.length; i++) {
    const dataUrl = await comoDataUrl(form.get(`foto${i}`));
    if (!dataUrl) return { error: "Una de las fotos llegó dañada. Quítala y vuelve a agregarla." } as const;
    fotos.push({ dataUrl, etiqueta: meta[i]?.etiqueta ?? null, interno: Boolean(meta[i]?.interno) });
  }
  const firmaUrl = await comoDataUrl(form.get("firma"));
  const firma = datos.firma as { nombre?: string; rut?: string | null } | null | undefined;
  return { datos: { ...datos, folio }, fotos, firma: firma && firmaUrl ? { nombre: String(firma.nombre ?? ""), rut: firma.rut ?? null, dataUrl: firmaUrl } : null } as const;
}

async function folioDe(ctx: { params: Promise<{ folio: string }> }) {
  return decodeURIComponent((await ctx.params).folio);
}

export async function POST(req: Request, ctx: { params: Promise<{ folio: string }> }) {
  try {
    const r = await leer(req, await folioDe(ctx));
    if (!r) return NextResponse.json({ ok: false, error: "El acta llegó incompleta." }, { status: 400 });
    if ("error" in r) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    const entrada = { ...(r.datos as unknown as ActaEntrada), fotos: r.fotos, firma: r.firma };
    const res = await guardarActaAction(entrada);
    return NextResponse.json(res, { status: res.ok ? 200 : 422 });
  } catch (err) {
    log.error("POST /api/visitas/:folio/acta", { err });
    return NextResponse.json({ ok: false, error: "No se pudo guardar en el servidor. Revisa la conexión e inténtalo otra vez." }, { status: 500 });
  }
}

export async function PUT(req: Request, ctx: { params: Promise<{ folio: string }> }) {
  try {
    const r = await leer(req, await folioDe(ctx));
    if (!r) return NextResponse.json({ ok: false, error: "La corrección llegó incompleta." }, { status: 400 });
    if ("error" in r) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    const { firma: _firma, fotos: _fotos, ...resto } = r.datos as Record<string, unknown>;
    void _firma;
    void _fotos;
    const entrada = {
      ...(resto as unknown as EdicionActaEntrada),
      fotosNuevas: r.fotos,
      firmaNueva: r.firma,
    };
    const res = await editarActaTecnicoAction(entrada);
    return NextResponse.json(res, { status: res.ok ? 200 : 422 });
  } catch (err) {
    log.error("PUT /api/visitas/:folio/acta", { err });
    return NextResponse.json({ ok: false, error: "No se pudo guardar en el servidor. Revisa la conexión e inténtalo otra vez." }, { status: 500 });
  }
}
