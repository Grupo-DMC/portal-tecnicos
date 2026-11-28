// Piezas compartidas de Clientes (panel-operacion.html › section[data-view="clientes"] y [data-view="cliente"]).

import type { ReactNode } from "react";
import type { EstadoVisita } from "@/lib/types";

/** Las iniciales del cuadrado oscuro (clMono de la demo): las dos primeras palabras. */
export const mono = (n: string) =>
  n
    .replace(/[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ% ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** «2026-11-27» → «27/11/2026» (pbFmt de la demo). */
export const fmt = (iso: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
};

export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** «hoy», «hace 1 día», «hace N días» (pbDias de la demo). */
export const haceDias = (n: number) => (n <= 0 ? "hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`);

/** Días entre dos fechas YYYY-MM-DD. */
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** «Cliente · Mall» → «Mall»: la tienda sin el nombre del cliente delante (la demo quita «Cliente, »). */
export function sinCliente(tienda: string, fant: string): string {
  for (const sep of [" · ", ", "]) if (tienda.startsWith(fant + sep)) return tienda.slice(fant.length + sep.length);
  return tienda;
}

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** CD_EST de la demo, con los dos estados que la demo no tiene (Pendiente y Reagendada). */
export const CD_EST: Record<EstadoVisita, { l: string; c: string; col: string }> = {
  COMPLETADA: { l: "Completada", c: "ok", col: "var(--green)" },
  PROGRAMADA: { l: "Programada", c: "prog", col: "var(--lilac)" },
  EN_CURSO: { l: "En curso", c: "curso", col: "#1F4FA8" },
  PENDIENTE: { l: "Pendiente", c: "open", col: "var(--red)" },
  REAGENDADA: { l: "Reagendada", c: "warn", col: "var(--amber-bar)" },
  CANCELADA: { l: "Cancelada", c: "off", col: "#B9AFBF" },
  CANCELADA_ADMIN: { l: "Cancelada por admin", c: "off", col: "#8E8696" },
};
export const ORDEN_EST = Object.keys(CD_EST) as EstadoVisita[];

const svg = (d: ReactNode) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);

/** Los íconos de la demo (IC y los sueltos de Clientes). */
export const IC = {
  back: svg(<path d="M19 12H5M11 6l-6 6 6 6" />),
  plus: svg(<path d="M12 5v14M5 12h14" />),
  edit: svg(
    <>
      <path d="M4 20h4L19 9l-4-4L4 16Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  editFila: svg(<path d="M4 20h4L19 9l-4-4L4 16Z" />),
  tienda: svg(<path d="M3 9.5 4.5 4h15L21 9.5M4 10v10h16V10M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />),
  tiendaCorta: svg(<path d="M3 9.5 4.5 4h15L21 9.5M4 10v10h16V10" />),
  buscar: svg(
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
};

/** El paginador de la demo (`.v-pager`): «1–25 de 62» y ‹ página / total ›. */
export function Paginador({
  id,
  pagina,
  porPagina,
  total,
  enPagina,
  onPagina,
}: {
  id: string;
  pagina: number;
  porPagina: number;
  total: number;
  enPagina: number;
  onPagina: (p: number) => void;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = enPagina ? (pagina - 1) * porPagina + 1 : 0;
  return (
    <div className="v-pager" id={id}>
      <span className="num">
        {desde}–{(pagina - 1) * porPagina + enPagina} de {total}
      </span>
      <span className="v-pager-btns">
        <button className="pg" type="button" disabled={pagina <= 1} aria-label="Página anterior" onClick={() => onPagina(pagina - 1)}>
          ‹
        </button>
        <span className="num">
          {pagina} / {paginas}
        </span>
        <button className="pg" type="button" disabled={pagina >= paginas} aria-label="Página siguiente" onClick={() => onPagina(pagina + 1)}>
          ›
        </button>
      </span>
    </div>
  );
}
