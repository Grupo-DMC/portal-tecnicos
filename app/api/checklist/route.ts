import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { sesionCon } from "@/lib/auth";
import { auditar } from "@/lib/data/auditoria";
import { registrarActividad } from "@/lib/data/actividad";
import { ErrorChecklist, guardarChecklistCompleto } from "@/lib/data/catalogos-guardado";
import { leerChecklist } from "@/lib/data/checklist-panel";
import { log } from "@/lib/log";
import { validar } from "@/lib/validacion/comun";
import { choqueDelBorrador, guardadoChecklist } from "@/lib/validacion/checklist";
import type { RespuestaGuardarChecklist } from "@/lib/contratos/checklist-panel";

// PUT /api/checklist: guarda las 8 listas del Checklist (y las secciones
// obligatorias del acta) en una sola transacción. Lo que estaba en la base y no
// viene se desactiva, nunca se borra; los códigos nacen aquí y ya no cambian.
// Las actas ya cerradas no se tocan.

export const dynamic = "force-dynamic";

const responder = (cuerpo: RespuestaGuardarChecklist, status = 200) =>
  NextResponse.json(cuerpo, { status, headers: { "Cache-Control": "private, no-store" } });

export async function PUT(req: Request) {
  // Solo desde el propio panel: un PUT con la cookie de sesión desde otro sitio no pasa.
  const origen = req.headers.get("origin");
  if (origen && new URL(origen).host !== new URL(req.url).host && origen !== `https://${req.headers.get("host")}`) {
    return responder({ ok: false, error: "Origen no permitido." }, 403);
  }
  const sesion = await sesionCon("checklist.editar");
  if (!sesion) return responder({ ok: false, error: "No tienes permiso para editar el checklist." }, 403);
  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ ok: false, error: "No se pudo leer lo que mandaste." }, 400);
  }
  const entrada = validar(guardadoChecklist, cuerpo, "guardarChecklist");
  if (!entrada.ok) return responder({ ok: false, error: entrada.error }, 400);
  const { borrador, secciones } = entrada.datos;
  const choque = choqueDelBorrador(borrador);
  if (choque) return responder({ ok: false, error: choque }, 409);

  try {
    const resumen = await guardarChecklistCompleto(borrador, secciones, sesion.usuario.id);
    await auditar(sesion, { accion: "checklist.editar", entidad: "checklist", detalle: { ...resumen, seccionesObligatorias: secciones } });
    await registrarActividad(sesion, { tipo: "maestro.checklist", texto: "cambió el checklist", enlace: "/admin/checklist" });
    revalidatePath("/admin", "layout");
    revalidatePath("/tecnico", "layout");
    return responder({ ok: true, datos: await leerChecklist() });
  } catch (err) {
    if (err instanceof ErrorChecklist) return responder({ ok: false, error: err.message }, 409);
    const texto = err instanceof Error ? err.message : String(err);
    if (/uq_\w*nombre/i.test(texto)) return responder({ ok: false, error: "Hay dos entradas con el mismo nombre en la misma lista." }, 409);
    if (/uq_\w*opcion|uq_\w*subtrabajo/i.test(texto)) {
      return responder({ ok: false, error: "Hay dos opciones con el mismo nombre dentro de la misma entrada." }, 409);
    }
    log.error("checklist.guardar", { err });
    return responder({ ok: false, error: "No se pudo guardar el checklist. Inténtalo otra vez." }, 500);
  }
}
