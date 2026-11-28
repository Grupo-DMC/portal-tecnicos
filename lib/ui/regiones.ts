// Las 16 regiones de Chile, de norte a sur.
export const REGIONES = [
  "Arica y Parinacota",
  "Tarapacá",
  "Antofagasta",
  "Atacama",
  "Coquimbo",
  "Valparaíso",
  "Metropolitana",
  "Libertador General Bernardo O'Higgins",
  "Maule",
  "Ñuble",
  "Biobío",
  "La Araucanía",
  "Los Ríos",
  "Los Lagos",
  "Aysén del General Carlos Ibáñez del Campo",
  "Magallanes y de la Antártica Chilena",
];

/** El nombre corto de la demo (panel-operacion.html › REGIONES), en el mismo orden. */
export const REGIONES_CORTAS = [
  "Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo", "Valparaíso", "Metropolitana", "O'Higgins",
  "Maule", "Ñuble", "Biobío", "Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes",
];

/**
 * La región con su nombre corto: sirve para comparar, porque en la base conviven
 * «La Araucanía» y «Araucanía». Lo que no se reconoce va tal cual.
 */
export function regionCorta(r: string | null | undefined): string {
  const t = String(r ?? "").trim();
  const i = REGIONES.indexOf(t);
  if (i >= 0) return REGIONES_CORTAS[i];
  const j = REGIONES_CORTAS.findIndex((c) => c.toLowerCase() === t.toLowerCase());
  return j >= 0 ? REGIONES_CORTAS[j] : t;
}

/** La región como está en REGIONES (lo que ofrecen los selectores), aunque se haya guardado con el nombre corto. */
export function regionDeLista(r: string | null | undefined): string {
  const i = REGIONES_CORTAS.indexOf(regionCorta(r));
  return i >= 0 ? REGIONES[i] : String(r ?? "");
}
