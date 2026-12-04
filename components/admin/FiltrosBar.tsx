"use client";

import DatePicker from "@/components/ui/DatePicker";
import { dmyAIso, isoADmy } from "@/lib/ui/fecha";
import { useState } from "react";
import SelectBuscable from "@/components/ui/SelectBuscable";
import SelectMultiple from "@/components/ui/SelectMultiple";
import Icono from "@/components/ui/Icono";
import PanelFiltros from "@/components/ui/PanelFiltros";

export interface CampoFiltro {
  id: string;
  label: string;
  valor: string;
  opciones: { v: string; t: string }[];
  onChange: (valor: string) => void;
  /**
   * "fecha" pinta un selector de día en vez de la lista; `opciones` va vacío.
   * "multi" deja marcar varias opciones: usa `valores` y `onChangeMulti`.
   */
  tipo?: "fecha" | "multi";
  valores?: string[];
  onChangeMulti?: (valores: string[]) => void;
  /** Lo que se lee en un campo "multi" con nada marcado. */
  textoVacio?: string;
}

export interface ChipFiltro {
  label: string;
  onQuitar: () => void;
}

/**
 * Barra de filtros del panel: búsqueda, botón que abre los selectores en la
 * hoja lateral de filtros, chips con lo que está filtrado y el conteo. Cada
 * selector aplica al elegir; «Ver resultados» solo cierra la hoja.
 */
export default function FiltrosBar({
  busqueda,
  phBusqueda,
  onBusqueda,
  campos,
  chips,
  onLimpiar,
  conteo,
  acciones,
}: {
  /** Si se omite, la barra va sin caja de búsqueda (vista de problemas). */
  busqueda?: string;
  phBusqueda?: string;
  onBusqueda?: (valor: string) => void;
  campos: CampoFiltro[];
  chips: ChipFiltro[];
  onLimpiar: () => void;
  conteo: string;
  /** Botones extra a la derecha de los chips (por ejemplo "Nueva visita"). */
  acciones?: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="barra">
      <div className="v-bar">
        {onBusqueda ? (
          <label className="v-search">
            <Icono nombre="buscar" />
            <input
              type="search"
              value={busqueda ?? ""}
              onChange={(e) => onBusqueda(e.target.value)}
              placeholder={phBusqueda}
              aria-label={phBusqueda}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
        ) : (
          <span />
        )}
        <div className="v-tools">
          <span className="pb-count">{conteo}</span>
          {campos.length > 0 ? (
            <button
              type="button"
              className={chips.length ? "v-fbtn on" : "v-fbtn"}
              aria-haspopup="dialog"
              aria-expanded={abierto}
              aria-label={chips.length ? `Filtros, ${chips.length} ${chips.length === 1 ? "puesto" : "puestos"}` : "Filtros"}
              onClick={() => setAbierto(true)}
            >
              <Icono nombre="filtros" />
              Filtros
              {chips.length ? <span className="v-fbadge">{chips.length}</span> : null}
            </button>
          ) : null}
          {acciones}
        </div>
      </div>

      {abierto && campos.length > 0 ? (
        <PanelFiltros onCerrar={() => setAbierto(false)} onLimpiar={onLimpiar} onVerResultados={() => setAbierto(false)}>
          {campos.map((c) => (
            <div key={c.id} className="fr">
              <label htmlFor={c.id}>{c.label}</label>
              {/* Toda lista se filtra escribiendo (sucursales, técnicos, estados…);
                  solo las de 3 opciones o menos son un desplegable puro. */}
              {c.tipo === "fecha" ? (
                <DatePicker modo="single" id={c.id} valor={isoADmy(c.valor)} maximo={null} onChange={(v) => c.onChange(dmyAIso(v))} />
              ) : c.tipo === "multi" ? (
                <SelectMultiple
                  id={c.id}
                  valores={c.valores ?? []}
                  opciones={c.opciones}
                  onChange={(v) => c.onChangeMulti?.(v)}
                  textoVacio={c.textoVacio ?? "Todos"}
                  ariaLabel={c.label}
                />
              ) : (
                <SelectBuscable
                  id={c.id}
                  valor={c.valor}
                  opciones={c.opciones}
                  onChange={c.onChange}
                  ariaLabel={c.label}
                  placeholder="Escribe para filtrar..."
                  // Las listas fijas de 3 o menos (Sí/No/Todos) no necesitan escribirse.
                  buscar={c.opciones.length > 3}
                />
              )}
            </div>
          ))}
        </PanelFiltros>
      ) : null}

      {chips.length > 0 ? (
        <div className="v-active">
          {chips.map((c) => (
            <span key={c.label} className="fchip">
              {c.label}
              <button type="button" onClick={c.onQuitar} aria-label={`Quitar ${c.label}`}>
                ✕
              </button>
            </span>
          ))}
          <button type="button" onClick={onLimpiar} className="enlace">
            Quitar todos
          </button>
        </div>
      ) : null}
    </div>
  );
}
