"use client";

// Va aparte de lib/ui/referencias: ese módulo no debe importar next/navigation
// (los tests simulan next/navigation importando referencias, y el ciclo se cuelga).

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CatalogoMotivo } from "@/lib/types";
import { useReferencias } from "@/lib/ui/referencias";

/**
 * Los motivos del Checklist al día para un formulario que se abre (Nueva visita,
 * «Agregar visita» del técnico). Parte con los del contexto y los pide de nuevo al
 * servidor: si alguien guardó el Checklist mientras este panel estaba abierto, el
 * formulario usa lo nuevo y el layout se refresca. Ver docs/bugs.md, B-03.
 */
export function useMotivosAlDia(): CatalogoMotivo[] {
  const ref = useReferencias();
  const router = useRouter();
  const [motivos, setMotivos] = useState(ref.motivos);
  useEffect(() => setMotivos(ref.motivos), [ref.motivos]);
  useEffect(() => {
    const control = new AbortController();
    fetch("/api/catalogos/motivos", { cache: "no-store", signal: control.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ ok: boolean; motivos?: CatalogoMotivo[] }>) : null))
      .then((r) => {
        if (!r?.ok || !r.motivos) return;
        if (JSON.stringify(r.motivos) === JSON.stringify(ref.motivos)) return;
        setMotivos(r.motivos);
        router.refresh();
      })
      .catch(() => {
        // Sin red se queda con los del contexto.
      });
    return () => control.abort();
    // Solo al abrir el formulario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return motivos;
}
