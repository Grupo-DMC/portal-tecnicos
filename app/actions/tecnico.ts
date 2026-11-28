"use server";

import { getSesion } from "@/lib/auth";
import { getVisitaCompletaPorFolio } from "@/lib/data/visitas";
import { listarMotivos, listarProblemas, listarTrabajos } from "@/lib/data/catalogos";
import { tpDetalle } from "@/lib/data/tecnico-panel";
import { participaEnVisita } from "@/lib/ui/estado";
import { validar } from "@/lib/validacion/comun";
import { entradaFolio } from "@/lib/validacion/visitas";
import { log } from "@/lib/log";
import type { TpDetalle } from "@/lib/contratos/tecnico";

/** El acta cerrada de una visita del técnico, para el panel de solo lectura (#tpDet). */
export async function detalleActaAction(folioPedido: string): Promise<{ ok: true; detalle: TpDetalle } | { ok: false; error: string }> {
  const sesion = await getSesion();
  if (!sesion?.tecnico) return { ok: false, error: "No encontramos esa visita." };
  const entrada = validar(entradaFolio, folioPedido, "detalleActa");
  if (!entrada.ok) return { ok: false, error: "No encontramos esa visita." };
  try {
    const v = await getVisitaCompletaPorFolio(entrada.datos);
    if (!v || !participaEnVisita(v, sesion.tecnico.id) || v.estado !== "COMPLETADA") {
      return { ok: false, error: "No encontramos esa visita." };
    }
    const [motivos, trabajos, problemas] = await Promise.all([listarMotivos(), listarTrabajos(), listarProblemas()]);
    return { ok: true, detalle: tpDetalle(v, { motivos, trabajos, problemas }) };
  } catch (err) {
    log.error("detalleActa", { err });
    return { ok: false, error: "No se pudo abrir el acta. Revisa la conexión e inténtalo otra vez." };
  }
}
