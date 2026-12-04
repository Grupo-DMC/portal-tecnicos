"use client";

// Panel lateral para mirar algo sin salir de la página. Se cierra con Esc, con la X o tocando fuera.
// El Tab no se escapa del panel y, al cerrarlo, el foco vuelve a quien lo abrió.

import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import Icono from "@/components/ui/Icono";

const ENFOCABLES = "button, input, select, textarea, summary, a[href], [tabindex]:not([tabindex='-1'])";

export default function PanelLateral({
  titulo,
  bajada,
  onCerrar,
  children,
  id,
  clase,
  pie,
  onEnviar,
}: {
  titulo: string;
  bajada?: string;
  onCerrar: () => void;
  children: React.ReactNode;
  /** Para el aria-controls del botón que lo abre. */
  id?: string;
  /** Clase extra de la hoja (por ejemplo, su ancho). */
  clase?: string;
  /** Los botones de abajo, fijos aunque el cuerpo se desplace. */
  pie?: React.ReactNode;
  /** Con esto, cuerpo y pie van en un formulario: Enter o un botón submit del pie lo envían. */
  onEnviar?: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const hoja = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const alCerrar = useRef(onCerrar);
  alCerrar.current = onCerrar;

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    const desplazamiento = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cerrar.current?.focus();
    // Las listas flotantes toman su Esc antes (captura en window) y lo marcan.
    const tecla = (e: globalThis.KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && alCerrar.current();
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = desplazamiento;
      if (antes && document.contains(antes)) antes.focus();
    };
  }, []);

  /** El Tab da la vuelta dentro de la hoja. Lo que va en una capa flotante (fuera de la hoja) no se toca. */
  function atraparTab(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab" || !hoja.current) return;
    const activo = document.activeElement as HTMLElement | null;
    if (!activo || !hoja.current.contains(activo)) return;
    const f = [...hoja.current.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
      (x) => !(x as HTMLButtonElement).disabled && x.getClientRects().length > 0
    );
    if (!f.length) return;
    const i = f.indexOf(activo);
    if (e.shiftKey && i <= 0) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && i === f.length - 1) {
      e.preventDefault();
      f[0].focus();
    }
  }

  const cuerpo = (
    <>
      <div className="sd-body sd-pila">{children}</div>
      {pie ? <div className="sd-foot">{pie}</div> : null}
    </>
  );

  return (
    <div
      id={id}
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="dmc sd-ov"
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div ref={hoja} className={clase ? `sd-sheet ${clase}` : "sd-sheet"} onKeyDown={atraparTab}>
        <div className="sd-head">
          <div>
            <h2>{titulo}</h2>
            {bajada ? <p>{bajada}</p> : null}
          </div>
          <button ref={cerrar} type="button" className="icon-btn" aria-label="Cerrar" onClick={onCerrar}>
            <Icono nombre="cerrar" />
          </button>
        </div>
        {onEnviar ? (
          <form className="sd-form" noValidate onSubmit={onEnviar}>
            {cuerpo}
          </form>
        ) : (
          cuerpo
        )}
      </div>
    </div>
  );
}
