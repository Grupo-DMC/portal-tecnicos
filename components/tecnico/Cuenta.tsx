"use client";

// Mi cuenta del técnico (tpCuenta de panel-operacion.html).

import { useState } from "react";
import type { TpVisita, TpYo } from "@/lib/contratos/tecnico";
import { Ic, TpGroup, minutosDe, tpDiff, tpDur } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";

type Periodo = "hoy" | "semana" | "mes";
const P: Record<Periodo, [string, number, string]> = {
  hoy: ["Hoy", 1, "hoy"],
  semana: ["Semana", 7, "últimos 7 días"],
  mes: ["Mes", 30, "últimos 30 días"],
};
const iniciales = (n: string) =>
  n
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export default function Cuenta({
  yo,
  visitas,
  hoy,
}: {
  yo: TpYo;
  visitas: TpVisita[];
  hoy: string;
}) {
  const { abrirDetalle, salir } = useTp();
  const [per, setPer] = useState<Periodo>("semana");
  const [, days, lbl] = P[per];
  const inP = (v: TpVisita) => tpDiff(v.fecha, hoy) <= 0 && tpDiff(v.fecha, hoy) > -days;
  const mias = visitas.filter((v) => !v.soyAyudante);
  const enPer = mias.filter((v) => inP(v) && v.estado !== "cancelada");
  const done = enPer.filter((v) => v.estado === "completada");
  const mins = done.reduce((s, v) => s + minutosDe(v.inicio, v.fin), 0);
  const probs = done.reduce((s, v) => s + v.problemasAbiertos, 0);

  return (
    <>
      <header className="tp-me">
        <span className="tp-av" aria-hidden="true">
          {iniciales(yo.nombre)}
        </span>
        <div>
          <h1>{yo.nombre}</h1>
          <p>{yo.cargo}</p>
        </div>
      </header>
      <div className="tp-wide">
        <div className="tp-col">
          <dl className="tp-dl tp-box">
            <div>
              <dt>RUT</dt>
              <dd className="num">{yo.rut}</dd>
            </div>
            <div>
              <dt>Correo</dt>
              <dd>{yo.correo}</dd>
            </div>
            <div>
              <dt>Teléfono</dt>
              <dd className="num">{yo.telefono || "Sin teléfono"}</dd>
            </div>
          </dl>
          <p className="tp-note" style={{ margin: 0 }}>
            Para cambiar estos datos, pídelo a coordinación.
          </p>
          <button className="tp-out" type="button" onClick={salir}>
            Cerrar sesión
            <Ic n="out" />
          </button>
        </div>
        <div className="tp-col">
          <section className="tp-sec">
            <div className="tp-h2">
              <h2>Mis visitas realizadas</h2>
              <small>{lbl}</small>
            </div>
            <div className="tp-seg" role="group" aria-label="Período">
              {(Object.keys(P) as Periodo[]).map((k) => (
                <button key={k} type="button" aria-pressed={per === k} onClick={() => setPer(k)}>
                  {P[k][0]}
                </button>
              ))}
            </div>
            <div className="tp-stats">
              <div className="tp-stat">
                <b className="num">{enPer.length}</b>
                <span>Asignadas</span>
              </div>
              <div className="tp-stat">
                <b className="num">{done.length}</b>
                <span>Completadas</span>
              </div>
              <div className="tp-stat">
                <b className="num">{mins ? tpDur(mins) : "—"}</b>
                <span>En terreno</span>
              </div>
              <div className="tp-stat">
                <b className="num">{probs}</b>
                <span>Problemas abiertos</span>
              </div>
            </div>
            <TpGroup
              list={[...done].sort((a, b) => b.fecha.localeCompare(a.fecha))}
              hoy={hoy}
              onDetalle={abrirDetalle}
              empty={
                <div className="tp-empty">
                  <b>No hay visitas cerradas en este período.</b>
                  {per !== "mes" ? (
                    <button className="btn-out sm" type="button" onClick={() => setPer("mes")}>
                      Ver el último mes
                    </button>
                  ) : null}
                </div>
              }
            />
          </section>
        </div>
      </div>
    </>
  );
}
