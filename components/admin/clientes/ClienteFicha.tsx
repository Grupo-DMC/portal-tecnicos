"use client";

// Ficha del cliente: panel-operacion.html › section[data-view="cliente"] (renderCliente, renderCdHist, cdS, CD_EST).

import { SkFilas } from "@/components/ui/Skeleton";
import { useBusquedaServidor } from "@/lib/ui/busqueda";
import { ANCLA_HISTORIAL, useIrAlAncla } from "@/lib/ui/historial";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Toast, useToast } from "@/components/ui/Toast";
import { iniciales } from "@/components/admin/usuarios/comun";
import { historialClienteAction, quitarContactoClienteAction } from "@/app/actions/clientes";
import { plural } from "@/lib/ui/plural";
import { puede, useReferencias } from "@/lib/ui/referencias";
import type { FichaCliente, PaginaHistorial } from "@/lib/data/clientes-ficha";
import type { Cliente, EstadoVisita, Marca } from "@/lib/types";
import ClienteHoja, { type ClienteRut } from "./ClienteHoja";
import ContactoModal from "./ContactoModal";
import MarcaModal from "./MarcaModal";
import { CD_EST, IC, MESES, ORDEN_EST, Paginador, diasEntre, fmt, haceDias, pct, sinCliente } from "./comun";
import LogoCliente from "./LogoCliente";

const POR_PAGINA = 15;

export interface ContactoFicha {
  id: number;
  nombre: string;
  cargo: string;
  /** La marca, si es contacto de una marca que no se llama como el cliente. */
  marca: string | null;
  email: string | null;
  telefono: string | null;
  recibeActas: boolean;
}

type Dialogo = { tipo: "cliente" } | { tipo: "marca"; marca: Marca | null } | { tipo: "contacto" };

export default function ClienteFicha({
  cliente,
  ficha,
  historial,
  marcas,
  sucursalesPorMarca,
  contactos,
  otros,
  hoy,
  ver,
  logo = null,
}: {
  cliente: Cliente;
  ficha: FichaCliente | null;
  /** La primera página del historial, sin filtros. */
  historial: PaginaHistorial | null;
  marcas: Marca[];
  sucursalesPorMarca: Record<number, number>;
  contactos: ContactoFicha[] | null;
  otros: ClienteRut[];
  hoy: string;
  ver: { tiendas: boolean; marcas: boolean; problemas: boolean };
  /** Marca de tiempo del logo del cliente (lib/data/cliente-logo.ts), o null si no tiene. */
  logo?: string | null;
}) {
  const router = useRouter();
  const ref = useReferencias();
  const { toast, aviso } = useToast();
  useIrAlAncla(ANCLA_HISTORIAL);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [todas, setTodas] = useState(false);
  const [estado, setEstado] = useState<EstadoVisita | "">("");
  const [q, setQ] = useState("");
  const [pagina, setPagina] = useState(1);
  const tituloHist = useRef<HTMLHeadingElement>(null);

  const c = cliente;
  const editarContactos = puede(ref, "clientes.editar") || puede(ref, "sucursales.editar");

  // El historial se pide al servidor de a 15 (lib/ui/busqueda: 250 ms al escribir, aborta el pedido anterior).
  const { datos: pag, lento } = useBusquedaServidor({
    params: { q, estado, pagina },
    inicial: historial,
    pedir: async (p) => {
      const r = await historialClienteAction(c.id, p);
      if (r.ok) return r.pagina;
      aviso(r.error);
      return undefined;
    },
  });

  function hecho(texto: string) {
    setDialogo(null);
    aviso(texto);
    router.refresh();
  }

  function filtrarEstado(k: EstadoVisita, bajar: boolean) {
    setEstado((e) => (e === k ? "" : k));
    setPagina(1);
    if (bajar) tituloHist.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function quitar(ct: ContactoFicha) {
    const r = await quitarContactoClienteAction(ct.id, c.id);
    if (!r.ok) return aviso(r.error ?? "No se pudo quitar.");
    aviso(`${ct.nombre} quitado de los contactos.`);
    router.refresh();
  }

  const activas = ficha?.tiendas.filter((t) => t.activo) ?? [];
  const nLoc = activas.length;
  const nIn = (ficha?.tiendas.length ?? 0) - nLoc;
  const m = new Set(activas.map((t) => t.mall).filter(Boolean)).size;
  const f = ficha;
  const est = f ? ORDEN_EST.map((k) => ({ k, ...CD_EST[k], n: f.porEstado[k] ?? 0 })).filter((x) => x.n) : [];
  const mMax = f ? Math.max(1, ...f.meses.map((x) => x.completadas + x.otras)) : 1;
  const tiendas = f?.tiendas ?? [];
  const tMax = Math.max(1, ...tiendas.map((t) => t.visitas));
  const tVistas = todas ? tiendas : tiendas.slice(0, 10);
  const mesDe = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1];

  return (
    <div className="dmc pagina">
      <section className="wrap cd" aria-labelledby="cdTitle">
        <div id="cdHead">
          <div className="vd-head">
            <Link className="back" href="/admin/clientes">
              {IC.back}Clientes
            </Link>
            <div className="cd-bar">
              <LogoCliente clienteId={c.id} nombre={c.nombreFantasia} version={logo} tamano="lg" />
              <div className="cd-t">
                <div className="vd-title">
                  <h1 id="cdTitle">{c.nombreFantasia}</h1>
                  <span className={`pill ${c.activo ? "ok" : "off"}`}>{c.activo ? "Activo" : "Inactivo"}</span>
                  {c.planCalibracion === true ? <span className="pill prog">En plan de calibración</span> : null}
                </div>
                <p className="vd-meta">
                  {c.razonSocial}, RUT <span className="num">{c.rut}</span>. {plural(nLoc, "local activo", "locales activos")} en{" "}
                  {plural(m, "mall", "malls")}.
                </p>
              </div>
              <div className="vd-ops">
                {ver.tiendas ? (
                  <Link className="btn-out" href={`/admin/sucursales?cliente=${c.id}`} id="cdSuc">
                    {IC.tiendaCorta}Editar sus locales
                  </Link>
                ) : null}
                {puede(ref, "clientes.editar") ? (
                  <button className="btn-pri" type="button" id="cdEdit" onClick={() => setDialogo({ tipo: "cliente" })}>
                    {IC.edit}Editar cliente
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {f ? (
          <section className="pv-strip cd-strip" id="cdKpis" aria-label="Resumen del cliente">
            <Kpi l="Visitas" v={f.total} n={`${f.ultimos12} en los últimos 12 meses`} />
            <Kpi l="Completadas" v={`${pct(f.completadas, f.total)}%`} n={`${f.completadas} de ${f.total}`} />
            <Kpi l="En espera" v={f.programadas} n={f.proxima ? `Próxima: ${fmt(f.proxima.fecha)}, ${f.proxima.folio}` : "Nada programado"} />
            <Kpi
              l="Problemas sin resolver"
              v={f.problemasAbiertos}
              n={`de ${plural(f.problemas, "registrado", "registrados")}`}
              cls={f.problemasAbiertos ? "red" : ""}
            />
            <Kpi
              l="Última visita hecha"
              v={f.ultimaHecha ? fmt(f.ultimaHecha.fecha) : "—"}
              n={f.ultimaHecha ? `${haceDias(diasEntre(f.ultimaHecha.fecha, hoy))}, ${f.ultimaHecha.folio}` : "Sin visitas completadas"}
            />
          </section>
        ) : null}

        <div className="pv-grid" id="cdGrid">
          {f ? (
            <>
              <section className="pv-card s8 cd-act" aria-labelledby="cdAT">
                <header className="pv-head">
                  <div>
                    <h2 id="cdAT">Actividad</h2>
                    <p>Visitas por mes, últimos 12 meses.</p>
                  </div>
                  <span className="pv-tag num">{plural(f.total, "visita", "visitas")} en total</span>
                </header>
                <div className="cd-months" role="img" aria-label={f.meses.map((x) => `${mesDe(x.mes)} ${x.completadas + x.otras}`).join(", ")}>
                  {f.meses.map((x, i) => (
                    <div
                      key={x.mes}
                      className="cd-m"
                      title={`${mesDe(x.mes)} ${x.mes.slice(0, 4)}: ${x.completadas} completadas, ${x.otras} otras`}
                    >
                      <span className="cd-m-v num">{x.completadas + x.otras || ""}</span>
                      <span className="cd-m-b">
                        <i className="o" style={{ height: `${(x.otras / mMax) * 100}%` }} />
                        <i className="c" style={{ height: `${(x.completadas / mMax) * 100}%` }} />
                      </span>
                      <span className={`cd-m-l${i === 11 ? " now" : ""}`}>{mesDe(x.mes).slice(0, 3)}</span>
                    </div>
                  ))}
                </div>
                <div className="cd-est">
                  {est.map((x) => (
                    <button key={x.k} type="button" className="cd-e" aria-pressed={estado === x.k} onClick={() => filtrarEstado(x.k, true)}>
                      <i style={{ background: x.col }} />
                      {x.l}
                      <b className="num">{x.n}</b>
                      <small className="num">{pct(x.n, f.total)}%</small>
                    </button>
                  ))}
                </div>
              </section>
              <section className="pv-card s4" aria-labelledby="cdMT">
                <header className="pv-head">
                  <div>
                    <h2 id="cdMT">Motivos más frecuentes</h2>
                  </div>
                  <span className="pv-tag">Histórico</span>
                </header>
                <ol className="cd-mot">
                  {f.motivos.map((x) => (
                    <li key={x.nombre}>
                      <span>{x.nombre}</span>
                      <b className="num">{x.n}</b>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          ) : null}

          <section className="pv-card s4" aria-labelledby="cdDT">
            <header className="pv-head">
              <div>
                <h2 id="cdDT">Datos del cliente</h2>
              </div>
            </header>
            <dl className="facts cd-facts">
              <div>
                <dt>Razón social</dt>
                <dd>{c.razonSocial}</dd>
              </div>
              <div>
                <dt>RUT</dt>
                <dd className="num">{c.rut}</dd>
              </div>
              <div>
                <dt>Locales</dt>
                <dd>
                  {nLoc} activos en {plural(m, "mall", "malls")}
                  {nIn ? `, ${nIn} inactivo${nIn > 1 ? "s" : ""}` : ""}
                </dd>
              </div>
              <div>
                <dt>Calibración</dt>
                <dd>
                  {c.planCalibracion === true ? "En plan: todas sus sucursales" : c.planCalibracion === false ? "No, cada sucursal por su cuenta" : "Sin indicar"}
                </dd>
              </div>
              <div>
                <dt>Garantía</dt>
                <dd>{c.garantiaMeses ? `${c.garantiaMeses} meses desde la instalación` : "Sin plan de garantía"}</dd>
              </div>
              {f ? (
                <div>
                  <dt>Problemas</dt>
                  <dd>
                    {f.problemas ? (
                      <>
                        {ver.problemas ? (
                          <Link className="link" href={`/admin/problemas?cliente=${c.id}`} data-cdprob="">
                            {f.problemasAbiertos} sin resolver
                          </Link>
                        ) : (
                          `${f.problemasAbiertos} sin resolver`
                        )}{" "}
                        de {f.problemas}
                      </>
                    ) : (
                      "Ninguno registrado"
                    )}
                  </dd>
                </div>
              ) : null}
              {c.notas ? (
                <div>
                  <dt>Notas</dt>
                  <dd>{c.notas}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {ver.marcas ? (
            <section className="pv-card s4" aria-labelledby="cdBT">
              <header className="pv-head">
                <div>
                  <h2 id="cdBT">
                    Marcas <span className="cc">{marcas.length}</span>
                  </h2>
                </div>
                {puede(ref, "marcas.crear") ? (
                  <button className="btn-out sm" type="button" data-mk="new" onClick={() => setDialogo({ tipo: "marca", marca: null })}>
                    {IC.plus}Agregar marca
                  </button>
                ) : null}
              </header>
              <ul className="cd-list">
                {marcas.map((mk) => (
                  <li key={mk.id}>
                    <span>
                      <b>{mk.nombre}</b>
                      <small>
                        {plural(sucursalesPorMarca[mk.id] ?? 0, "sucursal", "sucursales")}
                        {mk.activo ? "" : ", inactiva"}
                      </small>
                    </span>
                    {puede(ref, "marcas.editar") ? (
                      <button className="link" type="button" aria-label={`Editar ${mk.nombre}`} onClick={() => setDialogo({ tipo: "marca", marca: mk })}>
                        Editar
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {contactos ? (
            <section className="pv-card s4" aria-labelledby="cdCT">
              <header className="pv-head">
                <div>
                  <h2 id="cdCT">
                    Contactos <span className="cc">{contactos.length}</span>
                  </h2>
                </div>
                {editarContactos ? (
                  <button className="btn-out sm" type="button" id="cdAddCon" onClick={() => setDialogo({ tipo: "contacto" })}>
                    {IC.plus}Agregar
                  </button>
                ) : null}
              </header>
              {contactos.length ? (
                <ul className="cd-list">
                  {contactos.map((x) => (
                    <li key={x.id}>
                      <span className="cd-con">
                        <span className="mini-av" aria-hidden="true">
                          {iniciales(x.nombre)}
                        </span>
                        <span>
                          <b>{x.nombre}</b>
                          <small>
                            {x.cargo || "Sin cargo"}
                            {x.marca ? `, ${x.marca}` : ""}
                          </small>
                          <small>
                            {x.email ?? ""}
                            {x.telefono ? `${x.email ? ", " : ""}${x.telefono}` : ""}
                            {x.recibeActas ? " · recibe actas" : ""}
                          </small>
                        </span>
                      </span>
                      {editarContactos ? (
                        <button className="link" type="button" aria-label={`Quitar ${x.nombre}`} onClick={() => quitar(x)}>
                          Quitar
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="cd-empty">Todavía no tiene contactos, ni de la empresa ni de sus marcas.</p>
              )}
            </section>
          ) : null}

          {ver.tiendas && f ? (
            <section className="pv-card s12" aria-labelledby="cdTT">
              <header className="pv-head">
                <div>
                  <h2 id="cdTT">Sus tiendas</h2>
                  <p>Ordenadas por visitas completadas.</p>
                </div>
                <span className="pv-tag num">
                  {nLoc} activas de {tiendas.length}
                </span>
              </header>
              {tiendas.length ? (
                <>
                  <div className="v-table-wrap">
                    <table className="vt cd-t">
                      <thead>
                        <tr>
                          <th scope="col">Tienda</th>
                          <th scope="col">Mall</th>
                          <th scope="col">Comuna</th>
                          <th scope="col">Visitas</th>
                          <th scope="col">Última hecha</th>
                          <th scope="col">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tVistas.map((t) => (
                          <tr key={t.id}>
                            <td className="cd-tn">
                              <Link className="cd-f" href={`/admin/sucursales/${t.id}`}>
                                {sinCliente(t.nombre, c.nombreFantasia)}
                              </Link>
                            </td>
                            <td className="muted">{t.mall ?? "—"}</td>
                            <td className="muted">{t.comuna}</td>
                            <td>
                              <span className="cd-vis">
                                <span className="pb-track">
                                  <i style={{ width: `${(t.visitas / tMax) * 100}%`, background: "var(--ink)" }} />
                                </span>
                                <b className="num">{t.visitas}</b>
                              </span>
                            </td>
                            <td className="num muted">{t.ultima ? fmt(t.ultima) : "—"}</td>
                            <td>
                              <span className={`pill ${t.activo ? "ok" : "off"}`}>{t.activo ? "Activa" : "Inactiva"}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {tiendas.length > 10 ? (
                    <button className="link cd-more" type="button" id="cdMoreT" onClick={() => setTodas((x) => !x)}>
                      {todas ? "Ver solo las 10 con más visitas" : `Ver las ${tiendas.length} tiendas`}
                    </button>
                  ) : null}
                </>
              ) : (
                <p className="cd-empty">Este cliente no tiene sucursales. Créalas en Sucursales.</p>
              )}
            </section>
          ) : null}

          {f && pag ? (
            <section className="pv-card s12" id={ANCLA_HISTORIAL} aria-labelledby="cdHT">
              <header className="pv-head">
                <div>
                  <h2 id="cdHT" ref={tituloHist}>
                    Historial de visitas
                  </h2>
                </div>
                <span className="pv-tag num" id="cdHN">
                  {!estado && !q.trim() ? `${f.total} en total` : `${pag.total} de ${f.total}`}
                </span>
              </header>
              <div className="cd-htools">
                <label className="v-search">
                  {IC.buscar}
                  <span className="sr">Buscar en el historial</span>
                  <input
                    id="cdQ"
                    type="search"
                    placeholder="Buscar folio, tienda, técnico o motivo"
                    autoComplete="off"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPagina(1);
                    }}
                  />
                </label>
                <div className="v-active" id="cdHChips" hidden={!estado}>
                  {estado ? (
                    <span className="fchip">
                      Estado: {CD_EST[estado].l}
                      <button type="button" aria-label="Quitar filtro de estado" onClick={() => filtrarEstado(estado, false)}>
                        ✕
                      </button>
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="v-table-wrap" aria-busy={lento}>
                <table className="vt cd-h">
                  <thead>
                    <tr>
                      <th scope="col">Folio</th>
                      <th scope="col">Fecha</th>
                      <th scope="col">Tienda</th>
                      <th scope="col">Técnico</th>
                      <th scope="col">Motivo</th>
                      <th scope="col">Problemas</th>
                      <th scope="col">Estado</th>
                    </tr>
                  </thead>
                  <tbody id="cdHRows">
                    {lento ? (
                      <SkFilas columnas={7} filas={Math.min(15, Math.max(3, pag.filas.length))} />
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
                          <td>
                            <span className="cd-tn">{sinCliente(h.tienda, c.nombreFantasia)}</span>
                            {h.mall ? <span className="sub">{h.mall}</span> : null}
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
                        <td colSpan={7} className="v-empty">
                          No hay visitas con esa búsqueda.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Paginador id="cdHPager" pagina={pag.pagina} porPagina={POR_PAGINA} total={pag.total} enPagina={pag.filas.length} onPagina={setPagina} />
            </section>
          ) : null}
        </div>
      </section>

      {dialogo?.tipo === "cliente" ? (
        <ClienteHoja cliente={c} otros={otros} onCerrar={() => setDialogo(null)} onGuardado={(t) => hecho(t)} />
      ) : null}
      {dialogo?.tipo === "marca" ? (
        <MarcaModal clienteId={c.id} marca={dialogo.marca} marcas={marcas} onCerrar={() => setDialogo(null)} onGuardado={hecho} />
      ) : null}
      {dialogo?.tipo === "contacto" ? (
        <ContactoModal clienteId={c.id} fant={c.nombreFantasia} marcas={marcas} onCerrar={() => setDialogo(null)} onGuardado={hecho} />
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
