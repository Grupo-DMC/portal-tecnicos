"use client";

// Lo común a todos los buscadores (docs/bugs.md, B-01):
//
// - `useBusquedaServidor`: listas que filtra y pagina el servidor. Pide de nuevo
//   cuando cambian los parámetros; si solo cambió el texto espera 250 ms a que se
//   deje de escribir, y cada pedido nuevo aborta el anterior (AbortController), así
//   una respuesta vieja nunca pisa a la nueva. No vuelve a pedir lo que ya llegó del
//   servidor al cargar la página (antes un ref «primera» que en modo estricto pedía
//   dos veces). `lento` avisa cuando la respuesta tarda, para mostrar el esqueleto
//   en la tabla sin que parpadee vacía en los pedidos rápidos.
// - `useAtajoBuscar`: «/» enfoca el buscador (solo donde la demo lo tiene).
//
// Filtrar en el cliente es directo con `normalizar` (lib/ui/normalizar).

import { useEffect, useRef, useState, type RefObject } from "react";

export const ESPERA_BUSQUEDA_MS = 250;
/** Tras este tiempo sin respuesta se muestra el esqueleto en la tabla. */
export const ESPERA_ESQUELETO_MS = 300;

export function useBusquedaServidor<P extends { q: string }, R>({
  params,
  inicial,
  pedir,
  alError,
  version = 0,
}: {
  params: P;
  /** Lo que ya trajo el servidor para `params` iniciales. */
  inicial: R;
  /** Recibe la señal del pedido: si se aborta, lo que devuelva se descarta. Devuelve undefined si falló. */
  pedir: (params: P, senal: AbortSignal) => Promise<R | undefined>;
  alError?: (e: unknown) => void;
  /** Súbelo para volver a pedir con los mismos parámetros (tras guardar algo). */
  version?: number;
}): { datos: R; cargando: boolean; lento: boolean } {
  const [datos, setDatos] = useState(inicial);
  const [cargando, setCargando] = useState(false);
  const [lento, setLento] = useState(false);
  const clave = JSON.stringify(params);
  const primera = useRef<{ clave: string; version: number } | null>({ clave, version });
  const claveInicial = useRef(clave);
  const claveActual = useRef(clave);
  claveActual.current = clave;

  // Tras guardar algo (router.refresh) el servidor manda otra vez lo inicial: se toma
  // si la lista sigue con los parámetros de partida.
  useEffect(() => {
    if (claveActual.current === claveInicial.current) setDatos(inicial);
  }, [inicial]);
  const ultimaQ = useRef(params.q);
  const pedirRef = useRef(pedir);
  pedirRef.current = pedir;
  const errorRef = useRef(alError);
  errorRef.current = alError;

  useEffect(() => {
    // Lo inicial ya llegó con la página: no se pide otra vez (ni en modo estricto).
    if (primera.current && primera.current.clave === clave && primera.current.version === version) return;
    primera.current = null;
    const p = JSON.parse(clave) as P;
    const soloTexto = p.q !== ultimaQ.current;
    ultimaQ.current = p.q;
    const control = new AbortController();
    setCargando(true);
    const tLento = setTimeout(() => !control.signal.aborted && setLento(true), (soloTexto ? ESPERA_BUSQUEDA_MS : 0) + ESPERA_ESQUELETO_MS);
    const t = setTimeout(
      () => {
        pedirRef
          .current(p, control.signal)
          .then((r) => {
            if (control.signal.aborted) return;
            if (r !== undefined) setDatos(r);
          })
          .catch((e) => {
            if (!control.signal.aborted) errorRef.current?.(e);
          })
          .finally(() => {
            if (control.signal.aborted) return;
            clearTimeout(tLento);
            setCargando(false);
            setLento(false);
          });
      },
      soloTexto ? ESPERA_BUSQUEDA_MS : 0
    );
    return () => {
      control.abort();
      clearTimeout(t);
      clearTimeout(tLento);
    };
  }, [clave, version]);

  return { datos, cargando, lento };
}

/** «/» enfoca `caja`, salvo que se esté escribiendo en otro campo o haya un panel abierto. */
export function useAtajoBuscar(caja: RefObject<HTMLInputElement | null>, activo = true) {
  useEffect(() => {
    if (!activo) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const en = document.activeElement as HTMLElement | null;
      if (en?.closest("input, textarea, select, [contenteditable=true]")) return;
      if (document.querySelector('[aria-modal="true"], [data-flotante]')) return;
      e.preventDefault();
      caja.current?.focus();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [caja, activo]);
}
