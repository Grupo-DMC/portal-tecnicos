/**
 * La única normalización de texto para buscar y comparar (la `normV` de la
 * demo): minúsculas, sin tildes ni diéresis y sin espacios a los lados, así
 * «maipu» encuentra «Maipú». Todos los buscadores y comparaciones de nombres
 * pasan por aquí; no hay que escribir otra.
 */
export function normalizar(texto: string | null | undefined): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** ¿`texto` contiene la búsqueda `q` (ya normalizada o no)? Una búsqueda vacía calza con todo. */
export function coincide(texto: string | null | undefined, q: string): boolean {
  const n = normalizar(q);
  return !n || normalizar(texto).includes(n);
}
