"use client";

import { useEffect } from "react";
import { SIN_FILTROS, urlFiltrosVisitas } from "@/lib/ui/filtros-visitas";
import { puede, type Referencias } from "@/lib/ui/referencias";

// «Ver historial» de un cliente o de un local desde el acta: a la sección
// «Historial de visitas» de su ficha o, para quien no puede abrirla, a la lista
// de Visitas filtrada.

/** El id de la sección «Historial de visitas» en las fichas de cliente y de sucursal. */
export const ANCLA_HISTORIAL = "historial";

export function urlHistorialCliente(ref: Referencias, clienteId: number): string {
  if (puede(ref, "clientes.ver")) return `/admin/clientes/${clienteId}#${ANCLA_HISTORIAL}`;
  return urlFiltrosVisitas({ ...SIN_FILTROS, clienteIds: [String(clienteId)] });
}

export function urlHistorialSucursal(ref: Referencias, clienteId: number, sucursalId: number): string {
  if (puede(ref, "sucursales.ver")) return `/admin/sucursales/${sucursalId}#${ANCLA_HISTORIAL}`;
  // El filtro de tienda solo cuenta con su cliente elegido (ver filtros-visitas).
  return urlFiltrosVisitas({ ...SIN_FILTROS, clienteIds: [String(clienteId)], sucursalIds: [String(sucursalId)] });
}

/**
 * Baja hasta `#id` al llegar a la página con ese ancla. Hace falta porque, al
 * navegar, Next busca el destino cuando todavía está el esqueleto de
 * `loading.tsx`: no lo encuentra y no lo vuelve a intentar.
 */
export function useIrAlAncla(id: string) {
  useEffect(() => {
    const cuadro = requestAnimationFrame(() => {
      if (window.location.hash === `#${id}`) document.getElementById(id)?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(cuadro);
  }, [id]);
}
