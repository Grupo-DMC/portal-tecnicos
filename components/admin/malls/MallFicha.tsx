"use client";

// Ficha del mall: panel-operacion.html › section[data-view="mall"] (renderMall, renderMdHist, mdS).

import { SkFilas } from "@/components/ui/Skeleton";
import { useBusquedaServidor } from "@/lib/ui/busqueda";
import { useState } from "react";
import Link from "next/link";
import { Toast, useToast } from "@/components/ui/Toast";
import { historialMallAction } from "@/app/actions/malls";
import { CD_EST, IC, MESES, ORDEN_EST, Paginador, diasEntre, fmt, haceDias, mono, pct, sinCliente } from "@/components/admin/clientes/comun";
import { plural } from "@/lib/ui/plural";
import { puede, useReferencias } from "@/lib/ui/referencias";
import type { FichaMall, PaginaHistorialMall, TiendaDeMall } from "@/lib/data/malls-ficha";
import type { EstadoVisita, Mall } from "@/lib/types";
import MallDialogos, { type DialogoMall } from "./MallDialogos";
import { ICM } from "./iconos";

const POR_PAGINA = 15;

export default function MallFicha({
  mall,
  ficha,
  historial,
  hoy,
}: {
  mall: Mall;
  /** null sin permiso para ver visitas. */
  ficha: FichaMall | null;
  historial: PaginaHistorialMall | null;
  hoy: string;
}) {
  const ref = useReferencias();
  const { toast, aviso } = useToast();
  const [dialogo, setDialogo] = useState<DialogoMall | null>(null);
  const [estado, setEstado] = useState<EstadoVisita | "">("");
  const [q, setQ] = useState("");
  const [cli, setCli] = useState(0);
  const [pagina, setPagina] = useState(1);
  const m = mall;
  const editar = puede(ref, "malls.editar");

  // El historial se pide al servidor de a 15 (lib/ui/busqueda: 250 ms al escribir, aborta el pedido anterior).
  const { datos: pag, lento } = useBusquedaServidor({
    params: { q, estado, cli, pagina },
    inicial: historial,
    pedir: async (p) => {
      const r = await historialMallAction(m.id, { q: p.q, estado: p.estado, clienteId: p.cli, pagina: p.pagina });
      if (r.ok) return r.pagina;
      aviso(r.error);
      return undefined;
    },
  });

  // Sin permiso de visitas, las tiendas salen del contexto, sin cifras.
  const tiendas: TiendaDeMall[] =
    ficha?.tiendas ??
    ref.sucursales
      .filter((s) => s.mallId === m.id)
      .map((s) => {
        const c = ref.clientes.find((x) => x.id === s.clienteId);
        return {
          id: s.id,
          nombre: s.nombre,
          clienteId: s.clienteId,
          cliente: c?.nombreFantasia ?? "—",
          marca: ref.marcas.find((x) => x.id === s.marcaId)?.nombre ?? "",
          codigo: s.codigo,
          activo: s.activo,
          visitas: 0,
          ultima: null,
        };
      });
  const activas = tiendas.filter((t) => t.activo);
  const nCli = new Set(activas.map((t) => t.clienteId)).size;
  const f = ficha;
  const tMax = Math.max(1, ...tiendas.map((t) => t.visitas));
  const vMax = f ? Math.max(1, ...f.clientes.map((x) => x.visitas)) : 1;
  const mMax = f ? Math.max(1, ...f.meses.map((x) => x.completadas + x.otras)) : 1;
  const mesDe = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1];
  const cliElegido = f?.clientes.find((x) => x.id === cli);
  const conFiltro = Boolean(estado || q.trim() || cli);

  const tocarCliente = (id: number) => {
    setCli((x) => (x === id ? 0 : id));
    setPagina(1);
  };
  const abrirTiendas = () => setDialogo({ tipo: "tiendas", mall: m });

  return (
    <div className="dmc pagina">
      <section className="wrap cd md" aria-labelledby="mdTitle">
        <div id="mdHead">
          <div className="vd-head">
            <Link className="back" href="/admin/malls">
              {IC.back}Malls
            </Link>
            <div className="cd-bar">
              <span className="su-pin ma-pin" aria-hidden="true">
                {ICM.edificio}
              </span>
              <div className="cd-t">
                <div className="vd-title">
                  <h1 id="mdTitle">{m.nombre}</h1>
                  <span className={`pill ${m.activo ? "ok" : "off"}`}>{m.activo ? "Activo" : "Inactivo"}</span>
                </div>
                <p className="vd-meta">
                  {[m.direccion, m.comuna, m.region].filter(Boolean).join(", ")}. {plural(activas.length, "tienda activa", "tiendas activas")} de{" "}
                  {plural(nCli, "cliente", "clientes")}.
                </p>
              </div>
              {editar ? (
                <div className="vd-ops">
                  <button className="btn-out" type="button" id="mdEdit" onClick={() => setDialogo({ tipo: "mall", mall: m })}>
                    {IC.edit}Editar
                  </button>
                  <button className="btn-pri" type="button" id="mdTiendas" onClick={abrirTiendas}>
                    {IC.plus}Agregar o quitar tiendas
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {f ? (
          <section className="pv-strip cd-strip" id="mdKpis" aria-label="Resumen del mall">
            <Kpi l="Visitas" v={f.total} n={`${f.ultimos12} en los últimos 12 meses`} />
            <Kpi l="Completadas" v={f.total ? `${pct(f.completadas, f.total)}%` : "—"} n={`${f.completadas} de ${f.total}`} />
            <Kpi l="En espera" v={f.programadas} n={f.proxima ? `Próxima: ${fmt(f.proxima.fecha)}, ${f.proxima.folio}` : "Nada agendado"} />
            <Kpi
              l="Problemas sin resolver"
              v={f.problemasAbiertos}
              n={f.problemas ? `de ${plural(f.problemas, "registrado", "registrados")}` : "Ninguno registrado"}
              cls={f.problemasAbiertos ? "red" : ""}
            />
            <Kpi
              l="Última visita hecha"
              v={f.ultimaHecha ? fmt(f.ultimaHecha.fecha) : "—"}
              n={f.ultimaHecha ? `${haceDias(diasEntre(f.ultimaHecha.fecha, hoy))}, ${f.ultimaHecha.folio}` : "Todavía ninguna"}
            />
          </section>
        ) : null}

        <div className="pv-grid" id="mdGrid">
          <section className={`pv-card ${f ? "s8" : "s12"}`} aria-labelledby="mdST">
            <header className="pv-head">
              <div>
                <h2 id="mdST">
                  Sus tiendas <span className="cc">{tiendas.length}</span>
                </h2>
              </div>
              {editar ? (
                <button className="btn-out sm" type="button" data-mdt="" onClick={abrirTiendas}>
                  {IC.plus}Agregar o quitar
                </button>
              ) : null}
            </header>
            {tiendas.length ? (
              <ul className="ma-stores">
                {[...tiendas]
                  .sort((a, b) => b.visitas - a.visitas)
                  .map((t) => (
                    <li key={t.id}>
                      <Link href={`/admin/sucursales/${t.id}`}>
                        <span className="cl-mono sm" aria-hidden="true">
                          {mono(t.cliente)}
                        </span>
                        <span className="ma-sn">
                          <b>{sinCliente(t.nombre, t.cliente)}</b>
                          <small>
                            {t.cliente}
                            {t.marca && t.marca !== t.cliente ? `, ${t.marca}` : ""}
                            {t.codigo ? `. ${t.codigo}` : ""}
                          </small>
                        </span>
                        <span className="cd-vis">
                          <span className="pb-track">
                            <i style={{ width: `${(t.visitas / tMax) * 100}%`, background: "var(--ink)" }} />
                          </span>
                          <b className="num">{t.visitas}</b>
                        </span>
                        <span className="ma-last num">{t.ultima ? fmt(t.ultima) : "—"}</span>
                        <span className={`pill ${t.activo ? "ok" : "off"}`}>{t.activo ? "Activa" : "Inactiva"}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            ) : (
              <div className="ma-empty">
                <b>Este mall todavía no tiene tiendas</b>
                <span>Agrega sucursales que ya existen o crea una nueva directamente en este mall.</span>
                {editar ? (
                  <button className="btn-pri sm" type="button" data-mdt="" onClick={abrirTiendas}>
                    {IC.plus}Agregar tiendas
                  </button>
                ) : null}
              </div>
            )}
          </section>

          {f ? (
            <section className="pv-card s4" aria-labelledby="mdCT">
              <header className="pv-head">
                <div>
                  <h2 id="mdCT">Clientes en el mall</h2>
                </div>
              </header>
              {f.clientes.length ? (
                <ul className="ma-cli">
                  {f.clientes.map((x) => (
                    <li key={x.id}>
                      <button type="button" data-mdcli={x.id} aria-pressed={cli === x.id} onClick={() => tocarCliente(x.id)}>
                        <span className="cl-mono xs" aria-hidden="true">
                          {mono(x.nombre)}
                        </span>
                        <span className="ma-cn">
                          <b>{x.nombre}</b>
                          <small>{plural(x.tiendas, "tienda", "tiendas")}</small>
                        </span>
                        <span className="ma-cb">
                          <i style={{ width: `${(x.visitas / vMax) * 100}%` }} />
                        </span>
                        <b className="num">{x.visitas}</b>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="cd-empty">Sin clientes todavía.</p>
              )}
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
            </section>
          ) : null}

          {f && pag ? (
            <section className="pv-card s12" aria-labelledby="mdHT">
              <header className="pv-head">
                <div>
                  <h2 id="mdHT">Historial de visitas</h2>
                </div>
                <span className="pv-tag num" id="mdHN">
                  {conFiltro ? `${pag.total} de ${pag.todas}` : `${pag.todas} en total`}
                </span>
              </header>
              <div className="cd-htools">
                <label className="v-search">
                  {IC.buscar}
                  <span className="sr">Buscar en el historial</span>
                  <input
                    id="mdQ"
                    type="search"
                    placeholder="Buscar folio, tienda, cliente o técnico"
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
                    id="mdEst"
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
                <span className="v-active" id="mdChips" hidden={!cliElegido}>
                  {cliElegido ? (
                    <span className="fchip">
                      Cliente: {cliElegido.nombre}
                      <button type="button" aria-label="Quitar filtro de cliente" onClick={() => tocarCliente(cliElegido.id)}>
                        ✕
                      </button>
                    </span>
                  ) : null}
                </span>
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
                      <th scope="col">Estado</th>
                    </tr>
                  </thead>
                  <tbody id="mdHRows">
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
                            {h.hora ? <span className="sub">{h.hora}</span> : null}
                          </td>
                          <td>
                            <span className="cd-tn">{sinCliente(h.tienda, h.cliente)}</span>
                            <span className="sub">{h.cliente}</span>
                          </td>
                          <td>{h.tecnico}</td>
                          <td className="muted">{h.motivo}</td>
                          <td>
                            <span className={`pill ${CD_EST[h.estado].c}`}>{CD_EST[h.estado].l}</span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="v-empty">
                          <b>Nada que mostrar</b>
                          <span>{pag.todas ? "No hay visitas con esa búsqueda." : "Todavía no hay visitas registradas en este mall."}</span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Paginador id="mdHPager" pagina={pag.pagina} porPagina={POR_PAGINA} total={pag.total} enPagina={pag.filas.length} onPagina={setPagina} />
            </section>
          ) : null}
        </div>
      </section>
      {dialogo ? <MallDialogos dialogo={dialogo} onCerrar={() => setDialogo(null)} aviso={aviso} /> : null}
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
