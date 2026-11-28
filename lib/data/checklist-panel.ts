import "server-only";
import { consulta, num } from "@/lib/data/sql";
import { T } from "@/lib/db/esquema";
import {
  getPlantilla,
  listarCargos,
  listarEstadosProblema,
  listarGestionProblemas,
  listarInternos,
  listarMotivos,
  listarProblemas,
  listarSecciones,
  listarTrabajos,
  PLANTILLA_PROPIA,
} from "@/lib/data/catalogos";
import { leerSeccionesObligatorias } from "@/lib/data/secciones-acta";
import type { DatosChecklist } from "@/lib/contratos/checklist-panel";

/** Todo lo que muestra el Checklist del panel: las 8 listas, las secciones, la plantilla y los problemas por estado. */
export async function leerChecklist(): Promise<DatosChecklist> {
  const [
    secciones,
    seccionesMotivo,
    motivos,
    seccionesTrabajo,
    trabajos,
    seccionesProblema,
    tipos,
    internos,
    gestion,
    estados,
    porEstado,
    cargos,
    plantilla,
  ] = await Promise.all([
    leerSeccionesObligatorias(),
    listarSecciones("MOTIVO"),
    listarMotivos(),
    listarSecciones("TRABAJO"),
    listarTrabajos(),
    listarSecciones("PROBLEMA"),
    listarProblemas(),
    listarInternos(),
    listarGestionProblemas(),
    listarEstadosProblema(),
    consulta<{ estado: string; n: number }>(`SELECT estado, COUNT(*) AS n FROM ${T.problema} GROUP BY estado`),
    listarCargos(),
    getPlantilla(PLANTILLA_PROPIA),
  ]);
  return {
    secciones,
    seccionesMotivo,
    motivos,
    seccionesTrabajo,
    trabajos,
    seccionesProblema,
    tipos,
    internos,
    gestion,
    estados: estados.filter((e) => e.activo),
    problemasPorEstado: Object.fromEntries(porEstado.map((f) => [f.estado, num(f.n)])),
    cargos,
    plantilla,
  };
}
