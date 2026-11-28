import { z } from "zod";
import { arreglo, idPositivo, texto } from "./comun";

// El borrador del checklist (panel de administración). Todos los nombres y
// etiquetas son nvarchar(80); los rótulos de grupo, nvarchar(60).

const idOAlta = idPositivo.nullable();

const item = z.object({
  id: idOAlta,
  etiqueta: texto(80),
  permiteCantidad: z.boolean(),
});

const subtrabajo = item.extend({ grupo: texto(60).nullable().optional() });

const simple = z.object({ id: idOAlta, nombre: texto(80) });

const nombres = arreglo(texto(80), 300);

export const borradorChecklist = z.object({
  motivos: arreglo(
    z.object({
      id: idOAlta,
      nombre: texto(80),
      trabajos: nombres.optional(),
      seccion: texto(80).nullable().optional(),
    }),
    300
  ),
  problemas: arreglo(
    z.object({
      id: idOAlta,
      nombre: texto(80),
      grupoLabel: texto(60).nullable(),
      opciones: arreglo(subtrabajo, 300),
      seccion: texto(80).nullable().optional(),
    }),
    300
  ),
  trabajos: arreglo(
    z.object({
      id: idOAlta,
      nombre: texto(80),
      grupoLabel: texto(60).nullable(),
      subtrabajos: arreglo(subtrabajo, 300),
      seccion: texto(80).nullable().optional(),
      motivos: nombres.optional(),
    }),
    300
  ),
  seccionesMotivo: nombres.optional(),
  seccionesTrabajo: nombres.optional(),
  seccionesProblema: nombres.optional(),
  internos: arreglo(simple, 300).optional(),
  pendientes: arreglo(simple, 300).optional(),
  cargos: arreglo(simple, 300).optional(),
  gestionProblemas: arreglo(simple, 300).optional(),
  estadosProblema: arreglo(simple, 300).optional(),
});

/** Lo que manda el Checklist al guardar: las listas y las secciones obligatorias del acta, juntas. */
export const guardadoChecklist = z.object({
  borrador: borradorChecklist,
  secciones: z.object({ problemas: z.boolean(), interno: z.boolean(), fotos: z.boolean() }),
});

/** Qué secciones del acta del técnico son obligatorias (migración 042). */
export const seccionesObligatoriasActa = z.object({
  problemas: z.boolean(),
  interno: z.boolean(),
  fotos: z.boolean(),
});

/** El primer nombre repetido (sin distinguir mayúsculas ni espacios de los bordes), o null. */
function repetidos(nombres: string[]): string | null {
  const vistos = new Set<string>();
  for (const n of nombres) {
    const clave = n.trim().toLowerCase();
    if (!clave) continue;
    if (vistos.has(clave)) return n.trim();
    vistos.add(clave);
  }
  return null;
}

/**
 * Lo que impide guardar el borrador antes de que SQL Server lo rechace, dicho
 * para el coordinador, o null si nada: nombres repetidos en una lista, una
 * opción repetida dentro de un trabajo o un tipo, o dos grupos con el mismo
 * nombre.
 */
export function choqueDelBorrador(b: import("@/lib/contratos/checklist").BorradorChecklist): string | null {
  const choque =
    repetidos(b.motivos.map((m) => m.nombre)) ??
    repetidos(b.problemas.map((x) => x.nombre)) ??
    repetidos(b.trabajos.map((x) => x.nombre)) ??
    repetidos((b.internos ?? []).map((x) => x.nombre)) ??
    repetidos((b.pendientes ?? []).map((x) => x.nombre)) ??
    repetidos((b.cargos ?? []).map((x) => x.nombre)) ??
    repetidos((b.gestionProblemas ?? []).map((x) => x.nombre)) ??
    repetidos((b.estadosProblema ?? []).map((x) => x.nombre));
  if (choque) return `«${choque}» está dos veces en la misma lista.`;

  const seccion =
    repetidos(b.seccionesMotivo ?? []) ?? repetidos(b.seccionesTrabajo ?? []) ?? repetidos(b.seccionesProblema ?? []);
  if (seccion) return `Hay dos secciones llamadas «${seccion}» en la misma lista.`;

  const conGrupos = [
    ...b.problemas.map((p) => ({ nombre: p.nombre, rotulo: p.grupoLabel, items: p.opciones })),
    ...b.trabajos.map((t) => ({ nombre: t.nombre, rotulo: t.grupoLabel, items: t.subtrabajos })),
  ];
  for (const e of conGrupos) {
    const dup = repetidos(e.items.map((o) => o.etiqueta));
    if (dup) return `«${dup}» está dos veces dentro de «${e.nombre}».`;
    // Un grupo adicional con el mismo nombre que el primero se vería dos veces.
    const primero = e.rotulo?.trim().toLowerCase();
    const igual = primero ? e.items.find((o) => o.grupo?.trim().toLowerCase() === primero) : undefined;
    if (igual) return `En «${e.nombre}» hay dos grupos llamados «${igual.grupo?.trim()}».`;
  }
  return null;
}
