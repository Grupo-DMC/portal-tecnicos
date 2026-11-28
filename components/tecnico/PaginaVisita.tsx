"use client";

// La página de una visita (tpVisit de panel-operacion.html): cabecera, datos,
// ubicación y llamada, qué hay que hacer, la última visita al local, el botón
// principal según el estado y las otras acciones.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { iniciarVisitaAction } from "@/app/actions/visitas";
import type { TpVisita } from "@/lib/contratos/tecnico";
import Espera from "@/components/ui/Espera";
import { Ic, TpBadge, ahoraHM, slash, tpDayName, tpDayRel, tpDiff, tpFirst, tpOpenV } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";
import HojaAccion, { type AccionTp } from "@/components/tecnico/HojaAccion";

export interface UltimaVisita {
  folio: string;
  fecha: string;
  tecnico: string;
  motivos: string[];
  trabajos: string[];
  propia: boolean;
}

export default function PaginaVisita({
  v,
  hoy,
  ultima,
  puedeEstado,
}: {
  v: TpVisita;
  hoy: string;
  ultima: UltimaVisita | null;
  /** El rol puede reagendar, dejar pendiente y cancelar (celular.estado). */
  puedeEstado: boolean;
}) {
  const router = useRouter();
  const { aviso, abrirDetalle } = useTp();
  const [accion, setAccion] = useState<AccionTp | null>(null);
  const [iniciando, setIniciando] = useState(false);
  const open = tpOpenV(v);
  const today = tpDiff(v.fecha, hoy) <= 0;
  const tel = v.contacto?.tel ?? v.telLocal;
  const acta = `/tecnico/visita/${encodeURIComponent(v.folio)}/acta`;
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.cliente} ${v.mall || v.sucursal} ${v.direccion}`)}`;

  async function iniciar() {
    setIniciando(true);
    const r = await iniciarVisitaAction(v.folio).catch(() => ({ ok: false, error: "No se pudo iniciar. Revisa la conexión e inténtalo otra vez." }));
    if (!r.ok) {
      setIniciando(false);
      return aviso(r.error ?? "No se pudo iniciar la visita.");
    }
    aviso(`Visita iniciada a las ${ahoraHM()}. La hora quedó en el acta.`);
    router.push(acta);
    router.refresh();
  }

  let cta: React.ReactNode = null;
  if (v.estado === "en_curso" && v.tomadaPor) {
    cta = (
      <p className="tp-alert info">
        <Ic n="info" />
        <span>
          <b>
            {v.tomadaPor} la inició a las {v.inicio}.
          </b>
          {v.tomadaPor.split(" ")[0]} llena y cierra el acta.
        </span>
      </p>
    );
  } else if (v.estado === "en_curso") {
    cta = (
      <>
        <Link className="tp-cta" href={acta}>
          Continuar formulario
          <Ic n="arrow" />
        </Link>
        <p className="tp-note">Empezaste a las {v.inicio}.</p>
      </>
    );
  } else if (v.estado === "programada" || v.estado === "pendiente") {
    const boton = today ? (
      <button className="tp-cta" type="button" disabled={iniciando} onClick={iniciar}>
        <Espera activo={iniciando} accion="Iniciando">
          Iniciar visita
        </Espera>
        <Ic n="arrow" />
      </button>
    ) : (
      <button className="tp-cta" type="button" disabled>
        Se puede iniciar el {tpDayName(v.fecha)}
      </button>
    );
    cta = v.soyAyudante ? (
      <>
        <p className="tp-alert info">
          <Ic n="info" />
          <span>
            <b>Vas de ayudante de {v.tecnico}.</b>
          </span>
        </p>
        {boton}
      </>
    ) : (
      boton
    );
  } else if (v.estado === "completada") {
    cta = (
      <>
        <button className="tp-cta" type="button" onClick={() => abrirDetalle(v.folio)}>
          Ver el acta
          <Ic n="arrow" />
        </button>
        {v.corregible ? (
          <>
            <Link className="tp-btn" href={`/tecnico/visita/${encodeURIComponent(v.folio)}/corregir`}>
              Corregir el acta
              <Ic n="arrow" />
            </Link>
            <p className="tp-note">Puedes corregirla hasta el {v.editHasta}. La firma de la tienda se conserva.</p>
          </>
        ) : (
          <p className="tp-note">Solo lectura: el acta ya fue enviada a coordinación.</p>
        )}
      </>
    );
  } else if (v.estado === "reagendada") {
    cta = (
      <p className="tp-alert info">
        <Ic n="info" />
        <span>
          <b>
            Esta visita está reagendada
            {v.reagendada?.fecha ? ` para el ${tpDayName(v.reagendada.fecha)}${v.reagendada.hora ? ` a las ${v.reagendada.hora}` : ""}` : ""}.
          </b>
          {v.reagendada?.motivo}
        </span>
      </p>
    );
  } else {
    cta = (
      <p className="tp-alert">
        <Ic n="warn" />
        <span>
          <b>Esta visita está cancelada.</b>
          {v.cancelMotivo || "Coordinación la canceló."}
        </span>
      </p>
    );
  }

  const otras = open && puedeEstado && !v.tomadaPor && (!v.soyAyudante || v.estado === "en_curso");

  return (
    <div className="tp-vpage">
      <header className="tp-vh">
        <span className="tp-ct">
          <span className="tp-folio">{v.folio}</span>
          <TpBadge v={v} hoy={hoy} />
        </span>
        <h1>{v.sucursal}</h1>
        <p>{v.cliente}</p>
      </header>
      {v.noRealizada && open ? (
        <p className="tp-alert">
          <Ic n="warn" />
          <span>
            <b>Avisaste a las {v.noRealizada.hora} que no se pudo realizar.</b>
            {v.noRealizada.motivo}. Coordinación decide si se reagenda.
          </span>
        </p>
      ) : null}
      <details className="tp-box">
        <summary>
          Datos de la visita
          <span>
            {v.hora || "Sin hora"}
            <Ic n="chev" />
          </span>
        </summary>
        <dl className="tp-dl">
          <div>
            <dt>Fecha</dt>
            <dd>{tpFirst(tpDayRel(v.fecha, hoy))}</dd>
          </div>
          <div>
            <dt>Hora</dt>
            <dd>{v.hora || "Sin hora: cuando puedas en el día"}</dd>
          </div>
          <div>
            <dt>Dirección</dt>
            <dd>
              {v.direccion}
              <small>{v.mall || ""}</small>
            </dd>
          </div>
          <div>
            <dt>Motivo</dt>
            <dd>{v.motivos.join(", ")}</dd>
          </div>
          <div>
            <dt>Contacto</dt>
            <dd>
              {v.contacto ? (
                <>
                  {v.contacto.nombre}
                  <small>
                    {v.contacto.cargo || ""}
                    {v.contacto.tel ? `, ${v.contacto.tel}` : ""}
                  </small>
                </>
              ) : (
                "Sin contacto"
              )}
            </dd>
          </div>
          <div>
            <dt>{v.soyAyudante ? "Técnico" : "Ayudante"}</dt>
            <dd>{v.soyAyudante ? v.tecnico : v.ayudante || "Sin ayudante"}</dd>
          </div>
          <div>
            <dt>Pedida por</dt>
            <dd>{v.solicitadoPor}</dd>
          </div>
        </dl>
      </details>
      <div className="tp-2">
        <a className="tp-btn" href={maps} target="_blank" rel="noopener">
          <Ic n="pin" />
          Ver ubicación
        </a>
        {tel ? (
          <a className="tp-btn" href={`tel:${tel.replace(/\s/g, "")}`}>
            <Ic n="call" />
            Llamar
          </a>
        ) : (
          <a className="tp-btn" aria-disabled="true" role="link">
            <Ic n="call" />
            Sin teléfono
          </a>
        )}
      </div>
      {v.necesita ? (
        <div className="tp-ask">
          <small>Qué hay que hacer</small>
          <p>{v.necesita}</p>
        </div>
      ) : null}
      <details className="tp-box">
        <summary>
          Última visita al local
          <span>
            {ultima ? `${slash(ultima.fecha)} · ${ultima.tecnico}` : "Ninguna"}
            <Ic n="chev" />
          </span>
        </summary>
        <div className="tp-last">
          {ultima ? (
            <>
              <p>
                {tpFirst(tpDayName(ultima.fecha))}, {ultima.motivos.join(", ")}.
              </p>
              {ultima.trabajos.length ? (
                <div className="tp-tags">
                  {ultima.trabajos.map((t, i) => (
                    <span key={i}>{t}</span>
                  ))}
                </div>
              ) : null}
              {ultima.trabajos.length && ultima.propia ? (
                <button className="btn-out sm" type="button" onClick={() => abrirDetalle(ultima.folio)}>
                  Ver esa acta
                </button>
              ) : null}
            </>
          ) : (
            <p>Es la primera visita registrada a este local.</p>
          )}
        </div>
      </details>
      {cta}
      {otras ? (
        <details className="tp-other">
          <summary>
            Otras acciones de la visita
            <Ic n="chev" />
          </summary>
          <button className="tp-btn" type="button" onClick={() => setAccion("re")}>
            Reagendar visita
            <Ic n="cal" />
          </button>
          <button className="tp-btn" type="button" onClick={() => setAccion("no")}>
            No se pudo realizar
            <Ic n="warn" />
          </button>
          <button className="tp-link" type="button" onClick={() => setAccion("cancel")}>
            Cancelar la visita
          </button>
        </details>
      ) : null}
      {accion ? <HojaAccion kind={accion} v={v} hoy={hoy} onCerrar={() => setAccion(null)} /> : null}
    </div>
  );
}
