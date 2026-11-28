"use client";

// Detalle de una visita cerrada (#tpDet y tpDetail de panel-operacion.html):
// solo lectura, con el bloque oscuro de la hora, los indicadores, los datos,
// cada sección del acta y la firma. El RUT de quien recibió va enmascarado.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Capa } from "@/components/admin/usuarios/comun";
import { Sk } from "@/components/ui/Skeleton";
import { detalleActaAction } from "@/app/actions/tecnico";
import type { TpDetalle, TpItem } from "@/lib/contratos/tecnico";
import { Ic, rutaVisita, tpDayName, tpDur, tpFirst } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";

const FIRMA = (
  <svg viewBox="0 0 180 64" aria-hidden="true">
    <path
      d="M14 44c10-22 18-30 22-24s-8 30-2 30 14-30 22-30-4 24 4 24 12-18 18-18 2 14 8 14 10-10 16-10 4 8 10 8 12-6 20-6"
      fill="none"
      stroke="#231A29"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

function Tags({ items }: { items: TpItem[] }) {
  if (!items.length) return null;
  return (
    <span className="tp-tags">
      {items.map((i, k) => (
        <span key={k}>
          {i.n}
          {i.c > 1 ? <em>× {i.c}</em> : null}
        </span>
      ))}
    </span>
  );
}

export default function HojaDetalle({ folio, onCerrar }: { folio: string; onCerrar: () => void }) {
  const { aviso } = useTp();
  const [d, setD] = useState<TpDetalle | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    detalleActaAction(folio)
      .then((r) => {
        if (!vivo) return;
        if (r.ok) setD(r.detalle);
        else setError(r.error);
      })
      .catch(() => vivo && setError("No se pudo abrir el acta. Revisa la conexión e inténtalo otra vez."));
    return () => {
      vivo = false;
    };
  }, [folio]);

  function pdf() {
    aviso(`Descargando el PDF de ${folio}.`);
    const a = document.createElement("a");
    a.href = `/api/visita/acta/${encodeURIComponent(folio)}`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <Capa id="tpDet" clase="sheet tp-sheet" ambito="" tituloId="tpDetT" onCerrar={onCerrar}>
      <div className="m-form">
        <header className="m-head">
          <div>
            <h2 id="tpDetT">{d ? d.sucursal : "Visita"}</h2>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body" id="tpDetB" aria-busy={!d && !error}>
          {error ? (
            <div className="tp-empty">
              <b>{error}</b>
            </div>
          ) : !d ? (
            <>
              <Sk h={104} r={16} />
              <div className="tp-dk">
                <Sk h={58} r={12} />
                <Sk h={58} r={12} />
                <Sk h={58} r={12} />
              </div>
              <Sk h={220} r={16} />
              <Sk h={18} w="40%" />
              <Sk h={90} r={12} />
            </>
          ) : (
            <Contenido d={d} folio={folio} onPdf={pdf} onCerrar={onCerrar} />
          )}
        </div>
      </div>
    </Capa>
  );
}

function Contenido({ d, folio, onPdf, onCerrar }: { d: TpDetalle; folio: string; onPdf: () => void; onCerrar: () => void }) {
  const total = d.fotos.length + d.videos.length;
  return (
    <>
      <div className="tp-dhero">
        <span className="top">
          <span>{tpFirst(tpDayName(d.fecha))}</span>
          <span className="tp-bd done" style={{ background: "#fff", color: "var(--ink)" }}>
            Completada
          </span>
        </span>
        <b>
          {d.inicio ?? "—"} – {d.fin ?? "—"}
        </b>
        <small>{tpDur(d.minutos)} en terreno</small>
      </div>
      <div className="tp-dk">
        <div>
          <b className="num">{d.trabajos.length}</b>
          <span>Trabajos</span>
        </div>
        <div>
          <b className="num">{d.problemas.length}</b>
          <span>{d.problemas.length === 1 ? "Problema" : "Problemas"}</span>
        </div>
        <div>
          <b className="num">{d.fotos.length}</b>
          <span>Fotos</span>
        </div>
      </div>
      <dl className="tp-dl tp-box">
        <div>
          <dt>Folio</dt>
          <dd className="num">{d.folio}</dd>
        </div>
        <div>
          <dt>Cliente</dt>
          <dd>{d.cliente}</dd>
        </div>
        <div>
          <dt>Dirección</dt>
          <dd>{d.direccion}</dd>
        </div>
        <div>
          <dt>Motivo</dt>
          <dd>{d.motivos.join(", ")}</dd>
        </div>
        <div>
          <dt>Quién recibió</dt>
          <dd>
            {d.firma ? (
              <>
                {d.firma.nombre}
                <small>
                  {d.firma.cargo}, RUT {d.firma.rut}
                </small>
              </>
            ) : (
              "Sin firma"
            )}
          </dd>
        </div>
        <div>
          <dt>Ayudante</dt>
          <dd>{d.ayudante || "Sin ayudante"}</dd>
        </div>
      </dl>
      <section className="tp-dsec">
        <h3>Qué se pidió</h3>
        <p>{d.necesita || "Sin indicaciones."}</p>
      </section>
      <section className="tp-dsec">
        <h3>
          Trabajo realizado <small>{d.trabajos.length}</small>
        </h3>
        <ol className="tp-work">
          {d.trabajos.map((t, i) => (
            <li key={i}>
              <small>{t.tipo}</small>
              <b>{t.titulo}</b>
              <Tags items={t.items} />
            </li>
          ))}
        </ol>
      </section>
      {d.observacion ? (
        <section className="tp-dsec">
          <h3>Observación escrita</h3>
          <p>{d.observacion}</p>
        </section>
      ) : null}
      <section className="tp-dsec">
        <h3>
          Problemas levantados <small>{d.problemas.length}</small>
        </h3>
        {d.problemas.length ? (
          d.problemas.map((p, i) => (
            <div className="tp-prob" key={i}>
              <div>
                <b>{p.tipo}</b>
                <span className={`tp-bd ${p.resuelto ? "done" : "late"}`}>{p.resuelto ? "Resuelto" : "Abierto"}</span>
              </div>
              <Tags items={p.items} />
              {p.que ? <p>{p.que}</p> : null}
            </div>
          ))
        ) : (
          <p>No se levantaron problemas.</p>
        )}
      </section>
      <section className="tp-dsec">
        <h3>
          Fotos y videos <small>{total}</small>
        </h3>
        <div className="tp-media">
          {d.fotos.map((u, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} className="tp-ph" src={u} alt={`Foto ${i + 1}`} style={{ objectFit: "cover", width: "100%" }} />
          ))}
          {d.videos.map((x) => (
            <a key={x.url} className="tp-ph vid" href={x.url} target="_blank" rel="noopener">
              <Ic n="play" />
              Video {x.dur}
            </a>
          ))}
        </div>
      </section>
      {d.interno ? (
        <section className="tp-dsec">
          <h3>Comentario interno</h3>
          <div className="tp-int">
            <small>No lo ve el cliente</small>
            {d.interno.items.length ? (
              <span className="tp-tags">
                {d.interno.items.map((i) => (
                  <span key={i}>{i}</span>
                ))}
              </span>
            ) : null}
            {d.interno.texto ? <p>{d.interno.texto}</p> : null}
            {d.interno.fotos.length || d.interno.videos.length ? (
              <div className="tp-media">
                {d.interno.fotos.map((u) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={u} className="tp-ph" src={u} alt="Foto" style={{ objectFit: "cover", width: "100%" }} />
                ))}
                {d.interno.videos.map((u) => (
                  <a key={u} className="tp-ph vid" href={u} target="_blank" rel="noopener">
                    <Ic n="play" />
                    Video
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
      {d.firma ? (
        <section className="tp-dsec">
          <h3>Firma de la tienda</h3>
          <div className="tp-sign">
            {d.firma.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.firma.img} alt={`Firma de ${d.firma.nombre}`} style={{ width: 180, borderBottom: "1.5px solid var(--ink)" }} />
            ) : (
              FIRMA
            )}
            <p>
              <b>{d.firma.nombre}</b>, RUT {d.firma.rut}. Firmó a las {d.firma.hora}.
            </p>
          </div>
        </section>
      ) : null}
      <button className="tp-cta" type="button" onClick={onPdf}>
        Descargar PDF
        <Ic n="dl" />
      </button>
      <Link className="tp-btn" href={rutaVisita(folio)} onClick={onCerrar}>
        Abrir la visita
        <Ic n="arrow" />
      </Link>
      <p className="tp-note" style={{ margin: 0 }}>
        Solo lectura: el acta ya fue enviada a coordinación.
      </p>
    </>
  );
}
