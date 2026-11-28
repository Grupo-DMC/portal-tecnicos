"use client";

// Capa flotante común a todos los desplegables propios (listas de selección,
// menús de acciones, calendarios). Antes cada uno se posicionaba en absoluto
// dentro de su padre: en un panel lateral o una tarjeta con `overflow` quedaba
// recortado, no daba vuelta al chocar con el borde y empujaba el ancho.
//
// Ahora va en un portal colgado del body, con Floating UI: abre hacia arriba si
// abajo no cabe (flip), se corre para no salirse de la ventana (shift) y su alto
// se ajusta al espacio libre (size). El ancho mínimo es el del disparador y el
// máximo min(360px, 100vw - 24px), salvo que quien lo usa pida otro.
//
// Esc la cierra antes que el panel que la contiene: escucha en `window` en fase
// de captura, que corre antes que cualquier oyente de `document`.

import { autoUpdate, computePosition, flip, offset, shift, size, type Placement } from "@floating-ui/dom";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

const MARGEN = 12;

export interface OpcionesFlotante {
  placement?: Placement;
  /** Separación con el disparador, en px. */
  separacion?: number;
  /** Ancho máximo; por defecto min(360px, 100vw - 24px). `null` lo deja libre (solo el borde de la ventana). */
  anchoMaximo?: number | null;
  /** El ancho mínimo es el del disparador (por defecto sí). */
  anchoDelDisparador?: boolean;
  /** Alto máximo, en px; nunca más que el espacio libre en la ventana. */
  altoMaximo?: number;
}

/** Posición fija calculada para `flotante` junto a `ancla` mientras `abierto`. */
export function useFlotante(
  abierto: boolean,
  ancla: RefObject<HTMLElement | null>,
  flotante: RefObject<HTMLElement | null>,
  { placement = "bottom-start", separacion = 4, anchoMaximo = 360, anchoDelDisparador = true, altoMaximo = Infinity }: OpcionesFlotante = {}
): CSSProperties {
  const [estilo, setEstilo] = useState<CSSProperties>({ position: "fixed", top: 0, left: 0, zIndex: 140, visibility: "hidden" });

  useLayoutEffect(() => {
    if (!abierto) return;
    const a = ancla.current;
    const f = flotante.current;
    if (!a || !f) return;
    const actualizar = () =>
      computePosition(a, f, {
        strategy: "fixed",
        placement,
        middleware: [
          offset(separacion),
          flip({ padding: MARGEN }),
          shift({ padding: MARGEN }),
          size({
            padding: MARGEN,
            apply({ availableHeight, rects }) {
              const tope = Math.min(anchoMaximo ?? Infinity, window.innerWidth - 2 * MARGEN);
              Object.assign(f.style, {
                maxHeight: `${Math.max(120, Math.min(altoMaximo, availableHeight))}px`,
                maxWidth: `${tope}px`,
                minWidth: anchoDelDisparador ? `${Math.min(rects.reference.width, tope)}px` : "",
              });
            },
          }),
        ],
      }).then(({ x, y }) => setEstilo({ position: "fixed", top: y, left: x, zIndex: 140, visibility: "visible" }));
    return autoUpdate(a, f, actualizar);
  }, [abierto, ancla, flotante, placement, separacion, anchoMaximo, anchoDelDisparador, altoMaximo]);

  return estilo;
}

/**
 * Esc y clic afuera para una capa abierta. Esc gana a los paneles (captura en
 * window) y devuelve el foco al disparador.
 */
export function useCerrarFlotante(
  abierto: boolean,
  cerrar: (porTecla: boolean) => void,
  dentro: RefObject<HTMLElement | null>[]
) {
  const cb = useRef(cerrar);
  cb.current = cerrar;
  const refs = useRef(dentro);
  refs.current = dentro;
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      cb.current(true);
    };
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (refs.current.some((r) => r.current?.contains(t))) return;
      cb.current(false);
    };
    window.addEventListener("keydown", tecla, true);
    document.addEventListener("pointerdown", fuera);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      document.removeEventListener("pointerdown", fuera);
    };
  }, [abierto]);
}

/** El portal: lleva `.dmc` para que tome los estilos del sistema y `data-flotante` para que los paneles lo reconozcan. */
export function CapaFlotante({ children, clase = "dmc" }: { children: ReactNode; clase?: string }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={clase} data-flotante="">
      {children}
    </div>,
    document.body
  );
}
