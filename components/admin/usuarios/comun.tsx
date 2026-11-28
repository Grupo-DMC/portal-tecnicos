"use client";

// Piezas compartidas de Usuarios (panel-operacion.html › section[data-view="usuarios"]).

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ZONA } from "@/lib/ui/fecha";
import { telLocal } from "@/lib/ui/formato";
import { normalizar } from "@/lib/ui/normalizar";
import type { Tecnico } from "@/lib/types";

/** La búsqueda de la demo (normV): sin tildes y en minúsculas. */
export const normV = (s: string | null | undefined) => normalizar(s);

/** «Nombre Apellido»: como se llama al técnico en las listas (tecName de la demo). */
export const nombreCorto = (t: Pick<Tecnico, "nombres" | "apellidoPaterno">) => `${t.nombres} ${t.apellidoPaterno}`.trim();

/** Las dos primeras iniciales (initials de la demo). */
export const iniciales = (n: string) =>
  n
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export const correoValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

/** «9 1234 5678» a partir de los dígitos (telFmt de la demo). */
export function telFmt(d: string): string {
  d = String(d).replace(/\D/g, "");
  return d.length === 9 ? `${d[0]} ${d.slice(1, 5)} ${d.slice(5)}` : d;
}

/**
 * El teléfono guardado («+56 9 1234 5678») como se muestra en la tarjeta, o
 * null si no tiene: un «+56 9» sin dígitos también es «sin teléfono».
 */
export function telefonoVisible(guardado: string | null | undefined): string | null {
  const local = telLocal(guardado);
  if (local === null) return String(guardado).trim(); // un número de antes con otra forma: tal cual
  if (!local) return null;
  return `+56 ${telFmt("9" + local)}`;
}

/** Los 9 dígitos que van después del «+56» para el campo del formulario. */
export function telefonoEnCampo(guardado: string | null | undefined): string {
  const local = telLocal(guardado);
  if (local === null) return "";
  return local ? telFmt("9" + local) : "";
}

const RELOJ = new Intl.DateTimeFormat("sv-SE", {
  timeZone: ZONA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** «2026-11-27T08:01:00» (hora de Chile) → milisegundos, contados como si fuera UTC. */
function msDeMarca(marca: string): number | null {
  const m = marca.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
}

/**
 * Cuándo, contado desde ahora (usWhen de la demo): «hace 3 min», «hoy 09:05»,
 * «ayer 10:32», «hace 4 días» o «19/10/2026». Las marcas vienen de la base en
 * hora de Chile, sin zona; se comparan con la hora de Chile de este momento.
 */
export function cuando(marca: string | null | undefined, ahora: Date = new Date()): string {
  if (!marca) return "";
  const d = msDeMarca(marca);
  const n = msDeMarca(RELOJ.format(ahora));
  if (d === null || n === null) return marca;
  const min = Math.round((n - d) / 60000);
  if (min < 60) return `hace ${Math.max(min, 1)} min`;
  const dia = (ms: number) => Math.floor(ms / 864e5);
  const dias = dia(n) - dia(d);
  const hm = marca.slice(11, 16);
  if (dias === 0) return `hoy ${hm}`;
  if (dias === 1) return `ayer ${hm}`;
  if (dias < 7) return `hace ${dias} días`;
  return `${marca.slice(8, 10)}/${marca.slice(5, 7)}/${marca.slice(0, 4)}`;
}

/** ¿Es una cuenta de prueba? Lo dice el correo: «prueba-core@…», «test.x@…». */
export const esCuentaDePrueba = (email: string) => /(^|[._-])(prueba|test)([._-]|@)/i.test(email);

/**
 * La capa de un diálogo de la demo: el fondo `.ov` y el panel (`.sheet` lateral
 * o `.modal` centrado), colgados del body con su propio `.dmc`. Se cierra con
 * Esc, con la ✕ o tocando el fondo; el Tab no sale del panel y, al cerrar, el
 * foco vuelve a donde estaba.
 */
export function Capa({
  id,
  clase,
  tituloId,
  onCerrar,
  children,
  ambito = "usx",
  foco = ".m-body input:not([disabled]):not([type=hidden]), .m-body select:not([disabled])",
}: {
  id: string;
  /** «sheet», «modal» o «modal sm». */
  clase: string;
  tituloId: string;
  onCerrar: () => void;
  children: ReactNode;
  /** La clase que cuelga los estilos propios del panel (Usuarios: «usx»). */
  ambito?: string;
  /** Dónde va el foco al abrir: el primer campo que calce (si no hay, la ✕). */
  foco?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Como la demo: el foco va al primer campo; si no hay, a la ✕.
    const primero =
      panel.current?.querySelector<HTMLElement>(foco) ?? panel.current?.querySelector<HTMLElement>("[data-close]");
    primero?.focus();
    const tecla = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") cerrar.current();
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = scroll;
      antes?.focus?.();
    };
    // Solo al abrir: el selector de foco no cambia mientras la hoja está abierta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function atraparTab(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab" || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href]")].filter(
      (x) => !(x as HTMLButtonElement).disabled && x.offsetParent !== null
    );
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && i === f.length - 1) {
      e.preventDefault();
      f[0].focus();
    }
  }

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="dmc">
      <div className="ov" onClick={() => onCerrar()} />
      <div ref={panel} className={`${clase} ${ambito}`.trim()} id={id} role="dialog" aria-modal="true" aria-labelledby={tituloId} onKeyDown={atraparTab}>
        {children}
      </div>
    </div>,
    document.body
  );
}

/** El mensaje de error bajo un campo (`p.msg` de la demo). */
export function Msg({ id, texto }: { id: string; texto: string }) {
  return (
    <p className="msg" id={id} hidden={!texto} role={texto ? "alert" : undefined}>
      <span>{texto}</span>
    </p>
  );
}

/** Los íconos de la demo que no están en Icono. */
export const IC = {
  edit: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16Z" />
      <path d="m13.5 6.5 4 4" />
    </svg>
  ),
  editSolo: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16Z" />
    </svg>
  ),
  borrar: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
    </svg>
  ),
  ojo: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  celular: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </svg>
  ),
};
