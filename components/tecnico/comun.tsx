"use client";

// Piezas del panel de técnico (panel-operacion.html › #tp): íconos, fechas,
// la etiqueta de estado (tpBadge), la tarjeta de visita (tpCard) y la lista
// agrupada por día (tpGroup).

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { TpVisita } from "@/lib/contratos/tecnico";

/* ---------- Íconos de la demo (TP_IC, IC, TF_IC) ---------- */

export const TRAZOS = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4Z",
  list: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  call: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>',
  play: "M8 5v14l11-7Z",
  cal: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 10h16"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  out: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  plus: "M12 5v14M5 12h14",
  back: "M19 12H5M11 6l-6 6 6 6",
  chev: "m6 9 6 6 6-6",
  chevR: "m9 6 6 6-6 6",
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  dl: "M12 4v11M7 10l5 5 5-5M5 20h14",
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  check: "m5 12.5 4.5 4.5L19 7.5",
  rotL: "M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5",
  rotR: "M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5",
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  vid: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  sign: "M3 17c3-6 5-9 7-6s-1 7 2 7 3-6 5-6 2 3 4 3",
  swap: "M7 7h13l-4-4M17 17H4l4 4",
  wide: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 4h10M7 20h10"/>',
} as const;
export type Trazo = keyof typeof TRAZOS;

/** Un ícono de la demo (`icon()`): trazo sobre 24×24, lo pinta `svg.i`. */
export function Ic({ n }: { n: Trazo }) {
  const t: string = TRAZOS[n];
  return t.startsWith("<") ? (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: t }} />
  ) : (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d={t} />
    </svg>
  );
}

/* ---------- Fechas (tpD, tpDiff, tpDayName, tpDayRel, tpDur) ---------- */

export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const tpFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fechaDe = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};
/** Días desde hoy (negativo = antes). */
export const tpDiff = (iso: string, hoy: string) => Math.round((fechaDe(iso).getTime() - fechaDe(hoy).getTime()) / 864e5);
/** «jueves, 26 de noviembre». */
export const tpDayName = (iso: string) => {
  const d = fechaDe(iso);
  return `${DIAS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
};
/** «hoy, miércoles, 25 de noviembre», «ayer, …», «mañana, …». */
export const tpDayRel = (iso: string, hoy: string) => {
  const n = tpDiff(iso, hoy), b = tpDayName(iso);
  return n === 0 ? `hoy, ${b}` : n === -1 ? `ayer, ${b}` : n === 1 ? `mañana, ${b}` : b;
};
/** «37 min», «1 h 5 min». */
export const tpDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`);
export const minutosDe = (a: string | null, b: string | null) => {
  if (!a || !b) return 0;
  const [h1, m1] = a.split(":").map(Number), [h2, m2] = b.split(":").map(Number);
  return Math.max(0, h2 * 60 + m2 - h1 * 60 - m1);
};
/** 'AAAA-MM-DD' → 'DD/MM/AAAA'. */
export const slash = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const pad = (n: number) => String(n).padStart(2, "0");
export const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CL")} ${n === 1 ? uno : varios}`;
/** La hora de ahora, 'HH:MM'. */
export const ahoraHM = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/* ---------- Estado de las visitas ---------- */

export const tpOpenV = (v: TpVisita) => v.estado === "programada" || v.estado === "en_curso" || v.estado === "pendiente";
export const tpLate = (v: TpVisita, hoy: string) => tpOpenV(v) && tpDiff(v.fecha, hoy) < 0;
export const tpTitle = (v: Pick<TpVisita, "cliente" | "sucursal">) => `${v.cliente} · ${v.sucursal}`;
export const tpByTime = (a: TpVisita, b: TpVisita) => (a.hora || "99").localeCompare(b.hora || "99");
export const tpCmpDate = (a: TpVisita, b: TpVisita) => a.fecha.localeCompare(b.fecha) || tpByTime(a, b);
export const rutaVisita = (folio: string) => `/tecnico/visita/${encodeURIComponent(folio)}`;

export function TpBadge({ v, hoy }: { v: TpVisita; hoy: string }) {
  if (v.estado === "pendiente") return <span className="tp-bd warn">Avisaste que no se pudo</span>;
  if (v.estado === "en_curso") return <span className="tp-bd run">En curso</span>;
  if (v.estado === "completada") return <span className="tp-bd done">Completada</span>;
  if (v.estado === "cancelada") return <span className="tp-bd off">Cancelada</span>;
  if (v.estado === "reagendada") return <span className="tp-bd off">Reagendada</span>;
  if (tpLate(v, hoy)) return <span className="tp-bd late">Atrasada</span>;
  return <span className="tp-bd">Programada</span>;
}

/** La tarjeta de una visita (tpCard): las completadas abren el acta; las demás, la visita. */
export function TpCard({ v, hoy, onDetalle }: { v: TpVisita; hoy: string; onDetalle: (folio: string) => void }) {
  const done = v.estado === "completada";
  const late = tpLate(v, hoy);
  const cls = v.estado === "en_curso" ? "run" : done ? "done" : late ? "late" : "";
  const [, mm, dd] = v.fecha.split("-");
  const when: [string, string] = done
    ? [v.inicio ?? "—", tpDur(minutosDe(v.inicio, v.fin))]
    : v.estado === "en_curso"
      ? [v.inicio ?? "—", "empezó"]
      : late
        ? [`${dd}/${mm}`, v.hora || "sin hora"]
        : [v.hora || "—", v.hora ? "hrs" : "sin hora"];
  const meta = done
    ? `${tpDur(minutosDe(v.inicio, v.fin))} · ${plural(v.trabajos, "trabajo", "trabajos")} · ${plural(v.fotos, "foto", "fotos")}`
    : v.direccion;
  const help = v.soyAyudante ? "Vas de ayudante" : v.ayudante ? `Con ${v.ayudante.split(" ")[0]}` : null;
  const inner = (
    <>
      <span className="tp-when">
        <b>{when[0]}</b>
        <small>{when[1]}</small>
      </span>
      <span className="tp-cb">
        <span className="tp-ct">
          <TpBadge v={v} hoy={hoy} />
          {help ? <span className="tp-bd help">{help}</span> : null}
          <span className="tp-folio">{v.folio}</span>
        </span>
        <h3>{tpTitle(v)}</h3>
        <p>{v.motivos.join(" · ")}</p>
        <p>{meta}</p>
        {done ? (
          <span className="tp-go">
            Ver detalle
            <Ic n="chevR" />
          </span>
        ) : null}
      </span>
    </>
  );
  return (
    <li>
      {done ? (
        <button className={`tp-card ${cls}`} type="button" aria-label={`Ver detalle de ${v.folio}, ${tpTitle(v)}`} onClick={() => onDetalle(v.folio)}>
          {inner}
        </button>
      ) : (
        <Link className={`tp-card ${cls}`} href={rutaVisita(v.folio)}>
          {inner}
        </Link>
      )}
    </li>
  );
}

/** Las visitas agrupadas por día, con su conteo (tpGroup). */
export function TpGroup({
  list,
  hoy,
  empty,
  onDetalle,
}: {
  list: TpVisita[];
  hoy: string;
  empty: ReactNode;
  onDetalle: (folio: string) => void;
}) {
  if (!list.length) return <>{empty}</>;
  const days = [...new Set(list.map((v) => v.fecha))];
  return (
    <>
      {days.map((d) => {
        const vs = list.filter((v) => v.fecha === d);
        return (
          <Fragment key={d}>
            <p className="tp-day">
              {tpDayRel(d, hoy)} <small>{vs.length}</small>
            </p>
            <ul className="tp-list">
              {vs.map((v) => (
                <TpCard key={v.folio} v={v} hoy={hoy} onDetalle={onDetalle} />
              ))}
            </ul>
          </Fragment>
        );
      })}
    </>
  );
}
