"use client";

// Mis visitas (tpVisitas de panel-operacion.html): «Por hacer» con sus filtros y
// el botón de agregar visita, y el «Historial» con su período.

import { useState } from "react";
import type { TpVisita } from "@/lib/contratos/tecnico";
import { Ic, TpCard, TpGroup, tpCmpDate, tpDiff, tpLate, tpOpenV } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";
import HojaAgregar from "@/components/tecnico/HojaAgregar";

export type FiltroTp = "todas" | "hoy" | "curso" | "atrasadas" | "proximas";

export default function MisVisitas({
  visitas,
  hoy,
  filtroInicial,
  puedeAgregar,
}: {
  visitas: TpVisita[];
  hoy: string;
  filtroInicial: FiltroTp;
  puedeAgregar: boolean;
}) {
  const { abrirDetalle } = useTp();
  const [f, setF] = useState<FiltroTp>(filtroInicial);
  const [h, setH] = useState(7);
  const [agregar, setAgregar] = useState(false);
  const open = visitas.filter(tpOpenV);
  const F: Record<FiltroTp, [string, (v: TpVisita) => boolean]> = {
    todas: ["Todas", () => true],
    hoy: ["Hoy", (v) => v.fecha === hoy],
    curso: ["En curso", (v) => v.estado === "en_curso"],
    atrasadas: ["Atrasadas", (v) => tpLate(v, hoy)],
    proximas: ["Próximas", (v) => tpDiff(v.fecha, hoy) > 0],
  };
  const list = open.filter(F[f][1]).sort(tpCmpDate);
  const late = list.filter((v) => tpLate(v, hoy));
  const rest = list.filter((v) => !tpLate(v, hoy));
  const hist = visitas
    .filter((v) => !tpOpenV(v) && (h === 0 || tpDiff(v.fecha, hoy) > -h))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.inicio || "").localeCompare(a.inicio || ""));

  return (
    <>
      <header>
        <h1 className="tp-h1">Mis visitas</h1>
      </header>
      <div className="tp-wide">
        <div className="tp-col">
          <section className="tp-sec" aria-label="Por hacer">
            <div className="tp-tools">
              <div className="tp-chips" role="group" aria-label="Filtrar por estado">
                {(Object.keys(F) as FiltroTp[]).map((k) => (
                  <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>
                    {F[k][0]}
                    <span className="num">{open.filter(F[k][1]).length}</span>
                  </button>
                ))}
              </div>
              {puedeAgregar ? (
                <button className="tp-add" type="button" aria-label="Agregar visita" title="Agregar visita" onClick={() => setAgregar(true)}>
                  <Ic n="plus" />
                </button>
              ) : null}
            </div>
            {late.length ? (
              <>
                <p className="tp-day" style={{ color: "var(--red)" }}>
                  Atrasadas <small>{late.length}</small>
                </p>
                <ul className="tp-list">
                  {late.map((v) => (
                    <TpCard key={v.folio} v={v} hoy={hoy} onDetalle={abrirDetalle} />
                  ))}
                </ul>
              </>
            ) : null}
            <TpGroup
              list={rest}
              hoy={hoy}
              onDetalle={abrirDetalle}
              empty={
                late.length ? null : (
                  <div className="tp-empty">
                    <b>{f === "todas" ? "No tienes visitas por hacer." : `Nada en «${F[f][0]}».`}</b>
                    {f === "todas" ? (
                      "Cuando coordinación te asigne una, aparece aquí."
                    ) : (
                      <button className="btn-out sm" type="button" onClick={() => setF("todas")}>
                        Ver todas
                      </button>
                    )}
                  </div>
                )
              }
            />
          </section>
        </div>
        <div className="tp-col">
          <section className="tp-sec" aria-label="Historial">
            <div className="tp-h2">
              <h2>Historial</h2>
            </div>
            <div className="tp-seg" role="group" aria-label="Período">
              {(
                [
                  [7, "7 días"],
                  [30, "30 días"],
                  [0, "Todo"],
                ] as const
              ).map(([n, l]) => (
                <button key={n} type="button" aria-pressed={h === n} onClick={() => setH(n)}>
                  {l}
                </button>
              ))}
            </div>
            <TpGroup
              list={hist}
              hoy={hoy}
              onDetalle={abrirDetalle}
              empty={
                <div className="tp-empty">
                  <b>No hay visitas en este período.</b>Prueba con un período más largo.
                </div>
              }
            />
          </section>
        </div>
      </div>
      {agregar ? <HojaAgregar hoy={hoy} onCerrar={() => setAgregar(false)} /> : null}
    </>
  );
}
