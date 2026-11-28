"use server";

import { z } from "zod";
import { sesionCon } from "@/lib/auth";
import { historialDeMall, type PaginaHistorialMall } from "@/lib/data/malls-ficha";
import { log } from "@/lib/log";
import { idPositivo, texto, validar } from "@/lib/validacion/comun";
import { ESTADO_VISITA_LABEL } from "@/lib/ui/estado";
import type { EstadoVisita } from "@/lib/types";

// La ficha del mall (panel-operacion.html › renderMdHist): el historial paginado en el servidor.

const ESTADOS = Object.keys(ESTADO_VISITA_LABEL) as [EstadoVisita, ...EstadoVisita[]];

const entradaHistorial = z.object({
  mallId: idPositivo,
  q: texto(100),
  estado: z.union([z.enum(ESTADOS), z.literal("")]),
  clienteId: z.number().int().min(0),
  pagina: z.number().int().min(1).max(100_000),
});

export async function historialMallAction(
  mallId: number,
  filtro: { q: string; estado: EstadoVisita | ""; clienteId: number; pagina: number }
): Promise<{ ok: true; pagina: PaginaHistorialMall } | { ok: false; error: string }> {
  if (!(await sesionCon("malls.ver")) || !(await sesionCon("visitas.ver"))) {
    return { ok: false, error: "No tienes permiso para ver las visitas." };
  }
  const e = validar(entradaHistorial, { mallId, ...filtro }, "historialMall");
  if (!e.ok) return e;
  try {
    return { ok: true, pagina: await historialDeMall(e.datos.mallId, e.datos) };
  } catch (err) {
    log.error("historialMall", { err });
    return { ok: false, error: "No se pudo cargar el historial." };
  }
}
