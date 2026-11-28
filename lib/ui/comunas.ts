// Comunas para el autocompletado de los formularios de mall y sucursal
// (panel-operacion.html › COM_REG, regionDe y #suComList). La región va con el
// nombre que usa la base (lib/ui/regiones), no con el corto de la demo.

import { REGIONES, regionDeLista } from "@/lib/ui/regiones";
import { normalizar } from "@/lib/ui/normalizar";

/** COM_REG de la demo: comuna → índice en REGIONES. */
const COM_REG: Record<string, number> = {
  Cerrillos: 6, "La Reina": 6, Huechuraba: 6, "La Florida": 6, "Puente Alto": 6, "Estación Central": 6, "Las Condes": 6,
  "San Bernardo": 6, Providencia: 6, Maipú: 6, Quilicura: 6, Pudahuel: 6, "San Miguel": 6, Vitacura: 6, Santiago: 6, Ñuñoa: 6,
  "La Serena": 4, Coquimbo: 4, Antofagasta: 2, Calama: 2, Copiapó: 3, "Viña del Mar": 5, Quilpué: 5, "La Calera": 5,
  Rancagua: 7, Chillán: 9, Talcahuano: 10, Concepción: 10, "Los Ángeles": 10, Temuco: 11, Valdivia: 12, "Puerto Montt": 13,
  "Puerto Varas": 13, Osorno: 13, Iquique: 1, Arica: 0, Curicó: 8, Talca: 8, "Punta Arenas": 15, Peñalolén: 6,
  "Lo Barnechea": 6, Recoleta: 6, Independencia: 6, Curauma: 5, "San Pedro de la Paz": 10, "San Antonio": 5,
};

/**
 * Comuna → región: las de la demo más las que ya están en la base (malls y
 * sucursales), para que la lista sirva también con datos reales.
 */
export function mapaComunas(lugares: { comuna?: string | null; region?: string | null }[]): Map<string, string> {
  const m = new Map<string, string>();
  // Una comuna escrita de dos formas en la base («Maipu» y «Maipú») va una sola vez, con la de la demo.
  const vistas = new Set<string>();
  for (const [c, i] of Object.entries(COM_REG)) {
    m.set(c, REGIONES[i]);
    vistas.add(normalizar(c));
  }
  for (const l of lugares) {
    const c = l.comuna?.trim();
    const r = regionDeLista(l.region);
    if (c && REGIONES.includes(r) && !vistas.has(normalizar(c))) {
      m.set(c, r);
      vistas.add(normalizar(c));
    }
  }
  return m;
}

/** Las comunas ordenadas, para el <datalist>. */
export const comunasOrdenadas = (m: Map<string, string>) => [...m.keys()].sort((a, b) => a.localeCompare(b, "es"));

/**
 * La comuna de la lista que corresponde a lo escrito, sin distinguir mayúsculas
 * ni tildes: «maipu» → { comuna: "Maipú", region: "Metropolitana…" }. Null si no está.
 */
export function buscarComuna(m: Map<string, string>, texto: string): { comuna: string; region: string } | null {
  const n = normalizar(texto);
  if (!n) return null;
  for (const [comuna, region] of m) if (normalizar(comuna) === n) return { comuna, region };
  return null;
}
