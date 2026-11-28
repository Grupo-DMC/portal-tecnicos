// Contrato del Checklist del panel (panel-operacion.html › section[data-view="checklist"]):
// lo que la página le pasa a la vista y lo que vuelve de PUT /api/checklist al guardar.

import type { SeccionesObligatorias } from "@/lib/contratos/secciones-acta";
import type {
  CatalogoCargo,
  CatalogoEstadoProblema,
  CatalogoGestionProblema,
  CatalogoInterno,
  CatalogoMotivo,
  CatalogoProblema,
  CatalogoSeccion,
  CatalogoTrabajo,
  ChecklistPlantilla,
} from "@/lib/types";

export interface DatosChecklist {
  secciones: SeccionesObligatorias;
  seccionesMotivo: CatalogoSeccion[];
  motivos: CatalogoMotivo[];
  seccionesTrabajo: CatalogoSeccion[];
  trabajos: CatalogoTrabajo[];
  seccionesProblema: CatalogoSeccion[];
  tipos: CatalogoProblema[];
  internos: CatalogoInterno[];
  gestion: CatalogoGestionProblema[];
  /** Solo los activos, en su orden. */
  estados: CatalogoEstadoProblema[];
  /** Cuántos problemas hay hoy en cada estado, por código. */
  problemasPorEstado: Record<string, number>;
  cargos: CatalogoCargo[];
  plantilla: ChecklistPlantilla | null;
}

export type RespuestaGuardarChecklist = { ok: true; datos: DatosChecklist } | { ok: false; error: string };
