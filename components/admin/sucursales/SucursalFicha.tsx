"use client";

// Ficha de la sucursal: panel-operacion.html › section[data-view="sucursal"]
// (renderSucursal, renderSdHist, sdS y el manejador de #sdVisit). El historial
// se pide al servidor de a 15 (historialSucursalAction).

import { SkFilas } from "@/components/ui/Skeleton";
import { useBusquedaServidor } from "@/lib/ui/busqueda";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Toast, useToast } from "@/components/ui/Toast";
import NuevaVisitaHoja, { motivoDeSucursal } from "@/components/admin/NuevaVisitaHoja";
import { historialSucursalAction, quitarContactoSucursalAction } from "@/app/actions/sucursales";
import { CD_EST, IC, MESES, ORDEN_EST, Paginador, diasEntre, fmt, haceDias, pct } from "@/components/admin/clientes/comun";
import { iniciales, telFmt } from "@/components/admin/usuarios/comun";
import { garantiaDe } from "@/lib/ui/garantia";
import { plural } from "@/lib/ui/plural";
import { puede, useReferencias } from "@/lib/ui/referencias";
import { regionCorta } from "@/lib/ui/regiones";
import { POR_PAGINA_HISTORIAL_SUCURSAL } from "@/lib/ui/sucursales";
import type { FichaSucursal, PaginaHistorialSucursal } from "@/lib/data/sucursales-ficha";
import type { Cliente, EstadoVisita, Sucursal } from "@/lib/types";
import SucursalHoja from "./SucursalHoja";
import ContactoSucursalModal from "./ContactoSucursalModal";
import { ICS, corto } from "./comun";

export interface ContactoTienda {
  contactoId: number;
  cargoId: number;
  nombre: string;
  cargo: string;
  email: string | null;
  telefono: string | null;
  /** De la tienda (cargo con alcance en esta sucursal). */
  propio: boolean;
  /** De dónde lo hereda: «cliente», «marca Volcom», «región Metropolitana». */
  de: string;
}

/** «+56 9 1234 5678» o «+56 2 2345 6789»; null si no tiene. */
export function telMostrar(g: string | null | undefined): string | null {
  const t = String(g ?? "").trim();
  if (!t) return null;
  let d = t.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("56")) d = d.slice(2);
  if (d.length === 9) return `+56 ${telFmt(d)}`;
  if (!d || d === "56" || d === "569") return null;
  return t;
}

export default function SucursalFicha({
  sucursal: s,
  cliente: c,
  marca,
  mall,
  ficha: f,
  historial,
  contactos,
  hoy,
  verCliente,
}: {
  sucursal: Sucursal;
  cliente: Cliente;
  marca: string;
  mall: string | null;
  ficha: FichaSucursal | null;
  historial: PaginaHistorialSucursal | null;
  contactos: ContactoTienda[] | null;
  hoy: string;
  verCliente: boolean;
}) {
  const router = useRouter();
  const ref = useReferencias();
  const { toast, aviso } = useToast();
  const [dialogo, setDialogo] = useState<"editar" | "contacto" | "visita" | null>(null);
  const [estado, setEstado] = useState<EstadoVisita | "">("");
  const [anio, setAnio] = useState(0);
  const [q, setQ] = useState("");
  const [pagina, setPagina] = useState(1);
  const [version, setVersion] = useState(0);

  const fant = c.nombreFantasia;
  const nombre = corto(s.nombre, fant);
  const editarContactos = puede(ref, "clientes.editar") || puede(ref, "sucursales.editar");
  const plan = c.planCalibracion === true ? "cliente" : s.planCalibracion === true ? "propio" : "no";
  const gar = garantiaDe(s, c, hoy);
  const region = regionCorta(s.region);

  // El historial se pide al servidor de a 15 (lib/ui/busqueda: 250 ms al escribir, aborta el pedido anterior).
  const { datos: pag, lento } = useBusquedaServidor({
    params: { q, estado, anio, pagina },
    inicial: historial,
    version,
    pedir: async (p) => {
      const r = await historialSucursalAction(s.id, p);
      if (r.ok) return r.pagina;
      aviso(r.error);
      return undefined;
    },
  });

  function hecho(texto: string, recargarHistorial = false) {
    setDialogo(null);
    aviso(texto);
    router.refresh();
    if (recargarHistorial) setVersion((x) => x + 1);
  }

  async function quitar(x: ContactoTienda) {
    const r = await quitarContactoSucursalAction(s.id, x.contactoId, x.cargoId);
    if (!r.ok) return aviso(r.error ?? "No se pudo quitar.");
    aviso(`${x.nombre} quitado de la tienda.`);
    router.refresh();
  }

  const propios = contactos?.filter((x) => x.propio) ?? [];
  const heredados = contactos?.filter((x) => !x.propio) ?? [];
  const mMax = f ? Math.max(1, ...f.meses.map((x) => x.completadas + x.otras)) : 1;
  const mesDe = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1];
  const tMax = f ? Math.max(1, ...f.tecnicos.map((t) => t.n)) : 1;
  const est = f
    ? [
        { l: "Completadas", n: f.completadas, col: "var(--purple)" },
        { l: "En espera", n: f.enEspera, col: "var(--lilac)" },
        { l: "Canceladas", n: f.canceladas, col: "#B9AFBF" },
      ]
    : [];
  const estTotal = est.reduce((a, x) => a + x.n, 0);
  const conFiltro = Boolean(estado || anio || q.trim());

  const conItem = (x: ContactoTienda) => {
    const tel = telMostrar(x.telefono);
    return (
      <li key={`${x.contactoId}-${x.cargoId}`}>
        <span className="cd-con">
          <span className="mini-av" aria-hidden="true">
            {iniciales(x.nombre)}
          </span>
          <span>
            <b>{x.nombre}</b>
            <small>
              {x.cargo || "Sin cargo"}
              {x.de ? `, ${x.de}` : ""}
              {tel ? `. ${tel}` : ""}
              {x.email ? `. ${x.email}` : ""}
            </small>
          </span>
        </span>
        {x.propio && editarContactos ? (
          <button className="icon-btn sm" type="button" aria-label={`Quitar ${x.nombre}`} title="Quitar de la tienda" onClick={() => quitar(x)}>
            ✕
          </button>
        ) : null}
      </li>
    );
  };

  return (
    <div className="dmc pagina">
      <section className="wrap cd sd" aria-labelledby="sdTitle">
        <div id="sdHead">
          <div className="vd-head">
            <Link className="back" href="/admin/sucursales">
              {IC.back}Sucursales
            </Link>
            <div className="cd-bar">
              <span className="su-pin" aria-hidden="true">
                {ICS.tienda}
              </span>
              <div className="cd-t">
                <p className="sd-cli">
                  {verCliente ? (
                    <Link className="link" href={`/admin/clientes/${c.id}`}>
                      {fant}
                    </Link>
                  ) : (
                    <b>{fant}</b>
                  )}
                  {marca && marca !== fant ? `, ${marca}` : ""}
                </p>
                <div className="vd-title">
                  <h1 id="sdTitle">{nombre}</h1>
                  <span className={`pill ${s.activo ? "ok" : "off"}`}>{s.activo ? "Activa" : "Inactiva"}</span>
                  {s.codigo ? <span className="su-cod">{s.codigo}</span> : null}
                </div>
                <p className="vd-meta">
                  {mall ? `${mall}. ` : "A la calle. "}
                  {s.direccion}, {s.comuna}, {region}.
                </p>
              </div>
              <div className="vd-ops">
                {puede(ref, "sucursales.editar") ? (
                  <button className="btn-out" type="button" id="sdEdit" onClick={() => setDialogo("editar")}>
                    {IC.edit}Editar
                  </button>
                ) : null}
                {puede(ref, "visitas.crear") && s.activo ? (
                  <button className="btn-pri" type="button" id="sdVisit" onClick={() => setDialogo("visita")}>
                    {ICS.cal}Agendar visita
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {f ? (
          <section className="pv-strip cd-strip" id="sdKpis" aria-label="Resumen de la sucursal">
            <Kpi l="Visitas" v={f.total} n={`${f.ultimos12} en los últimos 12 meses`} />
            <Kpi l="Completadas" v={f.total ? `${pct(f.completadas, f.total)}%` : "—"} n={`${f.completadas} de ${f.total}`} />
            <Kpi l="En espera" v={f.enEspera} n={f.proxima ? `Próxima: ${fmt(f.proxima.fecha)}, ${f.proxima.folio}` : "Nada agendado"} />
            <Kpi
              l="Problemas sin resolver"
              v={f.problemasAbiertos}
              n={f.problemas ? `de ${plural(f.problemas, "registrado", "registrados")}` : "Ninguno registrado"}
              cls={f.problemasAbiertos ? "red" : ""}
            />
            <Kpi
              l="Última visita hecha"
              v={f.ultimaHecha ? fmt(f.ultimaHecha.fecha) : "—"}
              n={f.ultimaHecha ? `${haceDias(diasEntre(f.ultimaHecha.fecha, hoy))}, ${f.ultimaHecha.folio}` : "Sin visitas completadas"}
            />
          </section>
        ) : null}

        <div className="pv-grid" id="sdGrid">
          <section className="pv-card s4" aria-labelledby="sdDT">
            <header className="pv-head">
              <div>
                <h2 id="sdDT">Datos de la tienda</h2>
              </div>
            </header>
            <dl className="facts cd-facts">
              <div>
                <dt>Cliente</dt>
                <dd>
                  {verCliente ? (
                    <Link className="link" href={`/admin/clientes/${c.id}`}>
                      {fant}
                    </Link>
                  ) : (
                    fant
                  )}
                </dd>
              </div>
              <div>
                <dt>Marca</dt>
                <dd>{marca || "—"}</dd>
              </div>
              <div>
                <dt>Mall</dt>
                <dd>{mall ?? "A la calle"}</dd>
              </div>
              <div>
                <dt>Dirección</dt>
                <dd>
                  {s.direccion}
                  <span className="muted d-block">
                    {s.comuna}, {region}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Teléfono</dt>
                <dd className="num">{telMostrar(s.telefono) ?? <span className="muted">Sin teléfono</span>}</dd>
              </div>
              <div>
                <dt>Instalación</dt>
                <dd className="num">{s.fechaInstalacion ? fmt(s.fechaInstalacion) : <span className="muted">Sin fecha</span>}</dd>
              </div>
              <div>
                <dt>Garantía</dt>
                <dd>
                  {gar.vence ? (
                    <>
                      {gar.vence >= hoy ? "Vigente" : "Vencida"} hasta {fmt(gar.vence)}
                      <span className="muted d-block">
                        {gar.origen === "SUCURSAL" ? `${gar.meses} meses propios` : `${gar.meses} meses del cliente`}
                      </span>
                    </>
                  ) : (
                    <span className="muted">Sin garantía definida</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Calibración</dt>
                <dd>{plan === "cliente" ? "Sí, por su cliente" : plan === "propio" ? "Sí, por cuenta propia" : "No está en plan"}</dd>
              </div>
              <div>
                <dt>Remota</dt>
                <dd>{s.remota === true ? "Sí" : s.remota === false ? "No" : <span className="muted">Sin indicar</span>}</dd>
              </div>
              {!s.activo && s.motivoInactivo ? (
                <div>
                  <dt>Motivo</dt>
                  <dd>{s.motivoInactivo}</dd>
                </div>
              ) : null}
              {s.notas ? (
                <div>
                  <dt>Notas</dt>
                  <dd>{s.notas}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {contactos ? (
            <section className="pv-card s4" aria-labelledby="sdCT">
              <header className="pv-head">
                <div>
                  <h2 id="sdCT">
                    Contactos <span className="cc">{contactos.length}</span>
                  </h2>
                </div>
                {editarContactos ? (
                  <button className="btn-out sm" type="button" id="sdAddCon" onClick={() => setDialogo("contacto")}>
                    {IC.plus}Agregar
                  </button>
                ) : null}
              </header>
              <p className="sd-sub">De la tienda</p>
              {propios.length ? <ul className="cd-list">{propios.map(conItem)}</ul> : <p className="cd-empty">Todavía no tiene contactos propios.</p>}
              <p className="sd-sub">Heredados del cliente, la marca o la región</p>
              {heredados.length ? (
                <ul className="cd-list">{heredados.map(conItem)}</ul>
              ) : (
                <p className="cd-empty">No hereda contactos. Se agregan en la ficha del cliente.</p>
              )}
            </section>
          ) : null}

          {f ? (
            <section className="pv-card s4" aria-labelledby="sdAT">
              <header className="pv-head">
                <div>
                  <h2 id="sdAT">Actividad</h2>
                </div>
              </header>
              <p className="sd-sub">Visitas por mes</p>
              <div className="cd-months sd-months" role="img" aria-label={f.meses.map((x) => `${mesDe(x.mes)} ${x.completadas + x.otras}`).join(", ")}>
                {f.meses.map((x, i) => (
                  <div key={x.mes} className="cd-m" title={`${mesDe(x.mes)} ${x.mes.slice(0, 4)}: ${x.completadas} completadas, ${x.otras} otras`}>
                    <span className="cd-m-v num">{x.completadas + x.otras || ""}</span>
                    <span className="cd-m-b">
                      <i className="o" style={{ height: `${(x.otras / mMax) * 100}%` }} />
                      <i className="c" style={{ height: `${(x.completadas / mMax) * 100}%` }} />
                    </span>
                    <span className={`cd-m-l${i === 11 ? " now" : ""}`}>{mesDe(x.mes).slice(0, 1).toUpperCase()}</span>
                  </div>
                ))}
              </div>
              <p className="sd-sub">Por estado</p>
              <div className="sd-est" role="img" aria-label={est.map((x) => `${x.l} ${x.n}`).join(", ")}>
                <span className="sd-est-bar">
                  {estTotal ? est.filter((x) => x.n).map((x) => <i key={x.l} style={{ width: `${(x.n / estTotal) * 100}%`, background: x.col }} />) : null}
                </span>
                <span className="sd-est-leg">
                  {est.map((x) => (
                    <span key={x.l}>
                      <i style={{ background: x.col }} />
                      {x.l} <b className="num">{x.n}</b>
                    </span>
                  ))}
                </span>
              </div>
              <p className="sd-sub">Técnicos que han ido</p>
              {f.tecnicos.length ? (
                <>
                  <ul className="sd-tecs">
                    {f.tecnicos.slice(0, 5).map((t) => (
                      <li key={t.nombre}>
                        <span className="mini-av" aria-hidden="true">
                          {iniciales(t.nombre)}
                        </span>
                        <span className="sd-tec-n">{t.nombre}</span>
                        <span className="sd-tec-b" aria-hidden="true">
                          <i style={{ width: `${(t.n / tMax) * 100}%` }} />
                        </span>
                        <b className="num">{t.n}</b>
                      </li>
                    ))}
                  </ul>
                  {f.tecnicos.length > 5 ? <p className="sd-more">+{f.tecnicos.length - 5} más</p> : null}
                </>
              ) : (
                <p className="cd-empty">Todavía no tiene visitas.</p>
              )}
            </section>
          ) : null}

          {f && pag ? (
            <section className="pv-card s12" aria-labelledby="sdHT">
              <header className="pv-head">
                <div>
                  <h2 id="sdHT">Historial de visitas</h2>
                </div>
                <span className="pv-tag num" id="sdHN">
                  {conFiltro ? `${pag.total} de ${f.total}` : `${f.total} en total`}
                </span>
              </header>
              <div className="cd-htools">
                <label className="v-search">
                  {IC.buscar}
                  <span className="sr">Buscar en el historial</span>
                  <input
                    id="sdQ"
                    type="search"
                    placeholder="Buscar folio, técnico o motivo"
                    autoComplete="off"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPagina(1);
                    }}
                  />
                </label>
                <label className="cl-sort">
                  <span className="sr">Estado</span>
                  <select
                    className="input sm"
                    id="sdEst"
                    value={estado}
                    onChange={(e) => {
                      setEstado(e.target.value as EstadoVisita | "");
                      setPagina(1);
                    }}
                  >
                    <option value="">Todos los estados</option>
                    {ORDEN_EST.map((k) => (
                      <option key={k} value={k}>
                        {CD_EST[k].l}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="cl-sort">
                  <span className="sr">Año</span>
                  <select
                    className="input sm"
                    id="sdAnio"
                    value={anio || ""}
                    onChange={(e) => {
                      setAnio(Number(e.target.value) || 0);
                      setPagina(1);
                    }}
                  >
                    <option value="">Todos los años</option>
                    {f.anios.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="v-table-wrap" aria-busy={lento}>
                <table className="vt cd-h sd-h">
                  <thead>
                    <tr>
                      <th scope="col">Folio</th>
                      <th scope="col">Fecha</th>
                      <th scope="col">Técnico</th>
                      <th scope="col">Motivo</th>
                      <th scope="col">Problemas</th>
                      <th scope="col">Estado</th>
                    </tr>
                  </thead>
                  <tbody id="sdHRows">
                    {lento ? (
                      <SkFilas columnas={6} filas={Math.min(15, Math.max(3, pag.filas.length))} />
                    ) : pag.filas.length ? (
                      pag.filas.map((h) => (
                        <tr key={h.id}>
                          <td className="num">
                            <Link className="cd-f" href={`/admin/visitas/${encodeURIComponent(h.folio)}`}>
                              {h.folio}
                            </Link>
                          </td>
                          <td className="num muted">
                            {fmt(h.fecha)}
                            {h.fechaHasta ? ` → ${fmt(h.fechaHasta)}` : ""}
                            {h.hora ? <span className="sub">{h.hora}</span> : null}
                          </td>
                          <td>{h.tecnico}</td>
                          <td className="muted">{h.motivo}</td>
                          <td>
                            {h.abiertos ? (
                              <span className="pill open">{h.abiertos} sin resolver</span>
                            ) : h.problemas ? (
                              <span className="muted">
                                {h.problemas} {h.problemas === 1 ? "resuelto" : "resueltos"}
                              </span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td>
                            <span className={`pill ${CD_EST[h.estado].c}`}>{CD_EST[h.estado].l}</span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="v-empty">
                          {f.total ? "No hay visitas con esa búsqueda." : "Esta tienda todavía no tiene visitas."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Paginador
                id="sdHPager"
                pagina={pag.pagina}
                porPagina={POR_PAGINA_HISTORIAL_SUCURSAL}
                total={pag.total}
                enPagina={pag.filas.length}
                onPagina={setPagina}
              />
            </section>
          ) : null}
        </div>
      </section>

      {dialogo === "editar" ? <SucursalHoja sucursal={s} onCerrar={() => setDialogo(null)} onGuardado={(t) => hecho(t)} /> : null}
      {dialogo === "contacto" ? (
        <ContactoSucursalModal sucursal={s} onCerrar={() => setDialogo(null)} onGuardado={(t) => hecho(t)} />
      ) : null}
      {dialogo === "visita" ? (
        <NuevaVisitaHoja
          precarga={{
            sucursalId: s.id,
            motivos: motivoDeSucursal(
              ref.motivos.filter((m) => m.activo !== false),
              plan !== "no"
            ),
            titulo: `Nueva visita a ${nombre}`,
            contacto: propios[0] ? { nombre: propios[0].nombre, cargo: propios[0].cargo } : null,
          }}
          onCerrar={() => setDialogo(null)}
          onAviso={aviso}
          onHecho={(m) => hecho(m, true)}
        />
      ) : null}
      <Toast texto={toast} variante="panel" />
    </div>
  );
}

function Kpi({ l, v, n, cls = "" }: { l: string; v: string | number; n: string; cls?: string }) {
  return (
    <div className={`pv-kpi pb-k ${cls}`.trim()}>
      <span className="pv-k-l">{l}</span>
      <span className="pv-k-v num">{v}</span>
      <span className="pv-k-n">{n}</span>
    </div>
  );
}
