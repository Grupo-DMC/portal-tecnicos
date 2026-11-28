"use client";

// Inicio del técnico (tpHome y tpNowCard de panel-operacion.html).

import { useEffect, useState } from "react";
import Link from "next/link";
import type { TpVisita, TpYo } from "@/lib/contratos/tecnico";
import {
  DIAS,
  Ic,
  MESES,
  TpCard,
  TpGroup,
  plural,
  tpByTime,
  tpCmpDate,
  tpDiff,
  tpDur,
  tpFirst,
  tpLate,
  tpOpenV,
  tpTitle,
} from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";

/** «23 min», al minuto, contado desde la llegada; se pone al día cada 30 s (tpTimers). */
export function Cronometro({ desde }: { desde: number | null }) {
  const [ahora, setAhora] = useState<number | null>(null);
  useEffect(() => {
    const tic = () => setAhora(Date.now());
    tic();
    const t = setInterval(tic, 30000);
    return () => clearInterval(t);
  }, []);
  const mins = desde && ahora ? Math.max(0, Math.floor((ahora - desde) / 60000)) : 0;
  return <b>{tpDur(mins)}</b>;
}

function TarjetaEnCurso({ v }: { v: TpVisita }) {
  return (
    <section className="tp-now" aria-label="Visita en curso">
      <span className="tp-now-h">
        <i className="tp-live" aria-hidden="true" />
        En curso desde las {v.inicio}
      </span>
      <h3>{tpTitle(v)}</h3>
      <p>
        {v.motivos.join(" · ")}. {v.direccion}
      </p>
      <div className="tp-timer">
        <Cronometro desde={v.inicioMs} />
        <span>en terreno</span>
      </div>
      <Link className="tp-cta" href={`/tecnico/visita/${encodeURIComponent(v.folio)}/acta`}>
        Continuar formulario
        <Ic n="arrow" />
      </Link>
    </section>
  );
}

export default function Inicio({ yo, visitas, hoy }: { yo: TpYo; visitas: TpVisita[]; hoy: string }) {
  const { abrirDetalle } = useTp();
  const deHoy = visitas.filter((v) => v.fecha === hoy && v.estado !== "cancelada" && v.estado !== "reagendada");
  // En curso: las que inició él (si la tomó el otro técnico, no es suya para continuar).
  const run = visitas.filter((v) => v.estado === "en_curso" && !v.tomadaPor);
  const late = visitas.filter((v) => tpLate(v, hoy) && v.estado !== "en_curso").sort(tpCmpDate);
  const next = deHoy.filter((v) => v.estado === "programada" || v.estado === "pendiente").sort(tpByTime);
  const prox = visitas.filter((v) => tpOpenV(v) && tpDiff(v.fecha, hoy) > 0).sort(tpCmpDate).slice(0, 2);
  const [a, m, d] = hoy.split("-").map(Number);
  const dia = new Date(Date.UTC(a, m - 1, d));

  return (
    <div className="tp-home">
      <div className="tp-col">
        <header className="tp-hello">
          <h1>
            Hola,<b>{yo.corto}</b>
          </h1>
          <p>
            <b>
              {tpFirst(DIAS[dia.getUTCDay()])}, {d} de {MESES[m - 1]}
            </b>
            <br />
            {yo.rut} · {yo.cargo} · {yo.correo}
          </p>
        </header>
        <nav className="tp-kpis" aria-label="Resumen del día">
          <Link href="/tecnico/visitas?f=hoy">
            <b className="num">{deHoy.length}</b>
            <span>Visitas hoy</span>
          </Link>
          <Link href="/tecnico/visitas?f=curso">
            <b className="num">{run.length}</b>
            <span>En curso</span>
          </Link>
          <Link href="/tecnico/visitas?f=atrasadas" className={late.length ? "warn" : undefined}>
            <b className="num">{late.length}</b>
            <span>Por cerrar</span>
          </Link>
        </nav>
        {run.map((v) => (
          <TarjetaEnCurso key={v.folio} v={v} />
        ))}
        <section className="tp-sec">
          <div className="tp-h2">
            <h2>{run.length ? "Lo que sigue hoy" : "Tus visitas de hoy"}</h2>
            <small>{plural(next.length, "pendiente", "pendientes")}</small>
          </div>
          {next.length ? (
            <ul className="tp-list">
              {next.map((v) => (
                <TpCard key={v.folio} v={v} hoy={hoy} onDetalle={abrirDetalle} />
              ))}
            </ul>
          ) : (
            <div className="tp-empty">
              <b>{run.length ? "Después de esta, nada más por hoy." : "No tienes visitas agendadas para hoy."}</b>
              Si te piden una en terreno, agrégala desde Mis visitas.
            </div>
          )}
        </section>
        {late.length ? (
          <section className="tp-sec">
            <div className="tp-h2">
              <h2>Quedaron sin cerrar</h2>
              <small>{plural(late.length, "visita", "visitas")}</small>
            </div>
            <ul className="tp-list">
              {late.map((v) => (
                <TpCard key={v.folio} v={v} hoy={hoy} onDetalle={abrirDetalle} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <aside className="tp-aside">
        {prox.length ? (
          <section className="tp-sec">
            <div className="tp-h2">
              <h2>Próximas</h2>
            </div>
            <TpGroup list={prox} hoy={hoy} empty={null} onDetalle={abrirDetalle} />
          </section>
        ) : null}
        <Link className="tp-more" href="/tecnico/visitas">
          Ver todas mis visitas
          <span className="num">
            {visitas.length}
            <Ic n="chevR" />
          </span>
        </Link>
      </aside>
    </div>
  );
}
