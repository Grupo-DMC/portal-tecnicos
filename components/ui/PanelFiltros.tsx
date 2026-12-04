"use client";

// Los filtros de las listas del panel, en una hoja a la derecha: los selectores
// arriba y «Limpiar» / «Ver resultados» fijos abajo. Las listas flotantes de los
// selectores y el calendario van en su propia capa, por encima de la hoja.
// Los chips con lo filtrado siguen bajo la barra de cada lista.

import type { FormEvent } from "react";
import PanelLateral from "@/components/ui/PanelLateral";

export default function PanelFiltros({
  id,
  onCerrar,
  onLimpiar,
  onVerResultados,
  claseGrilla,
  children,
}: {
  /** Para el aria-controls del botón «Filtros». */
  id?: string;
  onCerrar: () => void;
  onLimpiar: () => void;
  /** «Ver resultados»: aplica lo que haya en borrador. Quien lo usa decide si cierra. */
  onVerResultados: () => void;
  /** Clase extra de la grilla de campos. */
  claseGrilla?: string;
  /** Los campos, cada uno en su `.fr`. */
  children: React.ReactNode;
}) {
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onVerResultados();
  }

  return (
    <PanelLateral
      id={id}
      titulo="Filtros"
      clase="sd-filtros"
      onCerrar={onCerrar}
      onEnviar={enviar}
      pie={
        <>
          <button type="button" className="btn-out sm" onClick={onLimpiar}>
            Limpiar
          </button>
          <button type="submit" className="btn-pri sm">
            Ver resultados
          </button>
        </>
      }
    >
      <div className="v-filters">
        <div className={claseGrilla ? `v-fgrid ${claseGrilla}` : "v-fgrid"}>{children}</div>
      </div>
    </PanelLateral>
  );
}
