import { NextResponse } from "next/server";
import { getSesion } from "@/lib/auth";
import { listarMotivos } from "@/lib/data/catalogos";
import { log } from "@/lib/log";

// GET /api/catalogos/motivos: los motivos del Checklist guardado, con su sección,
// tal como los leen Nueva visita y «Agregar visita» del técnico (docs/bugs.md, B-03).
// Las referencias bajan una vez con el layout y Next no lo vuelve a pintar al
// navegar: quien tenía el panel abierto cuando otro guardó el Checklist seguía
// con la lista vieja. Cada formulario pide esta al abrirse.

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getSesion())) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const motivos = await listarMotivos();
    return NextResponse.json({ ok: true, motivos }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    log.error("catalogos.motivos", { err });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
