"use client";

// Lista de malls: panel-operacion.html › section[data-view="malls"] (renderMalls, maS).

import { useRecordado } from "@/lib/ui/filtro-recordado";
import { useAtajoBuscar } from "@/lib/ui/busqueda";
import { useMemo, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Toast, useToast } from "@/components/ui/Toast";
import { normV } from "@/components/admin/usuarios/comun";
import { IC, Paginador, mono } from "@/components/admin/clientes/comun";
import { plural } from "@/lib/ui/plural";
import { puede, useReferencias } from "@/lib/ui/referencias";
import { REGIONES_CORTAS, regionCorta } from "@/lib/ui/regiones";
import type { VisitasDeMall } from "@/lib/data/malls-ficha";
import type { Mall } from "@/lib/types";
import SelectBuscable from "@/components/ui/SelectBuscable";
import MallDialogos, { type DialogoMall } from "./MallDialogos";
import { ICM } from "./iconos";

type Kpi = "" | "act" | "con" | "sin" | "reg";
type Orden = "tiendas" | "nombre" | "visitas";
const POR_PAGINA = 20;
const RM = "Metropolitana";

export default function MallsView({ malls, visitas }: { malls: Mall[]; visitas: Record<number, VisitasDeMall> }) {
  const router = useRouter();
  const ref = useReferencias();
  const { toast, aviso } = useToast();
  // Búsqueda, región, orden, indicador y página se recuerdan: volver con ← desde una ficha los conserva.
  const [vista, setVista] = useRecordado("lista", { q: "", reg: "", orden: "tiendas" as Orden, kpi: "" as Kpi, pagina: 1 });
  const { q, reg, orden, kpi, pagina } = vista;
  const setQ = (v: string) => setVista((x) => ({ ...x, q: v }));
  const setReg = (v: string) => setVista((x) => ({ ...x, reg: v }));
  const setOrden = (v: Orden) => setVista((x) => ({ ...x, orden: v }));
  const setPagina = (v: number) => setVista((x) => ({ ...x, pagina: v }));
  const [dialogo, setDialogo] = useState<DialogoMall | null>(null);
  const buscador = useRef<HTMLInputElement>(null);
  const editar = puede(ref, "malls.editar");

  // Las tiendas activas y los clientes de cada mall salen de las sucursales del contexto.
  const porMall = useMemo(() => {
    const r = new Map<number, { activas: number; clientes: number[] }>();
    for (const s of ref.sucursales) {
      if (!s.mallId || !s.activo) continue;
      const x = r.get(s.mallId) ?? { activas: 0, clientes: [] };
      x.activas++;
      if (!x.clientes.includes(s.clienteId)) x.clientes.push(s.clienteId);
      r.set(s.mallId, x);
    }
    return r;
  }, [ref.sucursales]);
  const fant = (id: number) => ref.clientes.find((c) => c.id === id)?.nombreFantasia ?? "—";
  const nT = (m: Mall) => porMall.get(m.id)?.activas ?? 0;
  const nV = (m: Mall) => visitas[m.id]?.todas ?? 0;

  const act = malls.filter((m) => m.activo);
  const conT = act.filter((m) => nT(m) > 0);
  const enRM = act.filter((m) => regionCorta(m.region) === RM).length;
  const tiendasEnMalls = ref.sucursales.filter((s) => s.mallId && s.activo).length;
  const nReg = new Set(act.map((m) => regionCorta(m.region)).filter(Boolean)).size;

  const lista = useMemo(() => {
    const qn = normV(q.trim());
    const r = malls.filter((m) => {
      if (kpi && !m.activo) return false;
      if (kpi === "con" && !nT(m)) return false;
      if (kpi === "sin" && nT(m)) return false;
      if (kpi === "reg" && regionCorta(m.region) === RM) return false;
      if (reg && regionCorta(m.region) !== reg) return false;
      if (qn && ![m.nombre, m.direccion, m.comuna, m.region].some((x) => normV(x).includes(qn))) return false;
      return true;
    });
    const nombre = (a: Mall, b: Mall) => a.nombre.localeCompare(b.nombre, "es");
    r.sort(orden === "nombre" ? nombre : orden === "visitas" ? (a, b) => nV(b) - nV(a) || nombre(a, b) : (a, b) => nT(b) - nT(a) || nombre(a, b));
    return r;
    // nT y nV leen porMall y visitas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [malls, porMall, visitas, q, reg, orden, kpi]);

  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
  const pag = Math.min(pagina, paginas);
  const vistos = lista.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA);
  const max = Math.max(1, ...malls.map(nT));

  // «/» enfoca el buscador, como en la demo (fuera de campos y sin diálogos abiertos).
  useAtajoBuscar(buscador, !dialogo);

  const abrir = (e: MouseEvent, id: number) => {
    if ((e.target as HTMLElement).closest("a, button, input, select")) return;
    router.push(`/admin/malls/${id}`);
  };
  const tocarKpi = (k: Kpi) => {
    setVista((x) => ({ ...x, kpi: x.kpi === k ? "" : k, pagina: 1 }));
  };
  const k = (l: string, v: number, n: string, key: Kpi) => (
    <button type="button" className="pv-kpi cl-k" data-makpi={key} aria-pressed={kpi === key} onClick={() => tocarKpi(key)}>
      <span className="pv-k-l">{l}</span>
      <span className="pv-k-v num">{v}</span>
      <span className="pv-k-n">{n}</span>
    </button>
  );

  return (
    <div className="dmc pagina">
      <section className="wrap" aria-labelledby="maTitle">
        <header className="top">
          <div>
            <h1 id="maTitle">Malls</h1>
            <p id="maSub">
              {plural(act.length, "mall activo", "malls activos")} en {nReg} regiones.
            </p>
          </div>
          {puede(ref, "malls.crear") ? (
            <div className="v-actions">
              <button className="btn-pri" type="button" id="maNewBtn" onClick={() => setDialogo({ tipo: "mall", mall: null })}>
                {IC.plus}Nuevo mall
              </button>
            </div>
          ) : null}
        </header>
        <section className="pv-strip su-strip" id="maKpis" aria-label="Resumen de malls">
          {k("Activos", act.length, plural(malls.length - act.length, "inactivo", "inactivos"), "act")}
          {k("Con tiendas", conT.length, `${tiendasEnMalls.toLocaleString("es-CL")} tiendas activas en total`, "con")}
          {k("Sin tiendas", act.length - conT.length, "Creados pero sin sucursales", "sin")}
          {k("Fuera de Santiago", act.length - enRM, `${enRM} en la Región Metropolitana`, "reg")}
        </section>
        <section className="v-card">
          <div className="v-bar">
            <label className="v-search su-search">
              {IC.buscar}
              <span className="sr">Buscar mall, dirección o comuna</span>
              <input
                ref={buscador}
                id="maQ"
                type="search"
                placeholder="Buscar mall, dirección o comuna…"
                autoComplete="off"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPagina(1);
                }}
              />
              <kbd aria-hidden="true">/</kbd>
            </label>
            <div className="v-tools">
              <label className="cl-sort">
                <span className="sr">Región</span>
                <SelectBuscable
                  id="maReg"
                  valor={reg}
                  opciones={[{ v: "", t: "Todas las regiones" }, ...REGIONES_CORTAS.map((r) => ({ v: r, t: r }))]}
                  onChange={(v) => {
                    setReg(v);
                    setPagina(1);
                  }}
                  className="w-[12.5rem]!"
                />
              </label>
              <label className="cl-sort">
                <span className="sr">Ordenar por</span>
                <SelectBuscable
                  id="maSort"
                  valor={orden}
                  opciones={[
                    { v: "tiendas", t: "Más tiendas" },
                    { v: "nombre", t: "Nombre A–Z" },
                    { v: "visitas", t: "Más visitas" },
                  ]}
                  onChange={(v) => setOrden(v as Orden)}
                  buscar={false}
                  className="w-[9.5rem]!"
                />
              </label>
            </div>
          </div>
          <div className="v-active" id="maActive" hidden={!reg}>
            {reg ? (
              <span className="fchip">
                Región: {reg}
                <button type="button" data-marm="" aria-label="Quitar filtro de región" onClick={() => setReg("")}>
                  ✕
                </button>
              </span>
            ) : null}
          </div>
          <div className="v-table-wrap">
            <table className="vt ma-t">
              <thead>
                <tr>
                  <th scope="col">Mall</th>
                  <th scope="col">Comuna</th>
                  <th scope="col">Tiendas</th>
                  <th scope="col">Clientes</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="r">
                    <span className="sr">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody id="maRows">
                {vistos.length ? (
                  vistos.map((m) => {
                    const ts = nT(m);
                    const clis = (porMall.get(m.id)?.clientes ?? []).map(fant).sort((a, b) => a.localeCompare(b, "es"));
                    const href = `/admin/malls/${m.id}`;
                    return (
                      <tr key={m.id} className="v-row" data-href={href} onClick={(e) => abrir(e, m.id)}>
                        <td>
                          <span className="cl-who">
                            <span className="ma-ic" aria-hidden="true">
                              {ICM.edificio}
                            </span>
                            <span>
                              <Link className="cl-name" href={href}>
                                {m.nombre}
                              </Link>
                              <span className="sub">{m.direccion}</span>
                            </span>
                          </span>
                        </td>
                        <td>
                          {m.comuna || "—"}
                          <span className="sub">{m.region}</span>
                        </td>
                        <td className="cl-loc">
                          <b className="num">{ts}</b>
                          <span className="cl-locb">
                            <span className="pb-track">
                              <i style={{ width: `${(ts / max) * 100}%`, background: "var(--purple)" }} />
                            </span>
                            <span className="sub">
                              {ts ? plural(visitas[m.id]?.activas ?? 0, "visita hecha", "visitas hechas") : "Sin tiendas"}
                            </span>
                          </span>
                        </td>
                        <td>
                          {clis.length ? (
                            <span className="ma-clis" title={clis.join(", ")}>
                              {clis.slice(0, 5).map((c) => (
                                <span key={c} className="cl-mono xs" aria-hidden="true">
                                  {mono(c)}
                                </span>
                              ))}
                              {clis.length > 5 ? <span className="ma-more num">+{clis.length - 5}</span> : null}
                              <span className="sr">{clis.join(", ")}</span>
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          <span className={`pill ${m.activo ? "ok" : "off"}`}>{m.activo ? "Activo" : "Inactivo"}</span>
                        </td>
                        <td className="r">
                          <span className="cl-acts">
                            {editar ? (
                              <>
                                <button
                                  className="icon-btn sm"
                                  type="button"
                                  data-mat={m.id}
                                  aria-label={`Tiendas de ${m.nombre}`}
                                  title="Agregar o quitar tiendas"
                                  onClick={() => setDialogo({ tipo: "tiendas", mall: m })}
                                >
                                  {IC.tienda}
                                </button>
                                <button
                                  className="icon-btn sm"
                                  type="button"
                                  data-maedit={m.id}
                                  aria-label={`Editar ${m.nombre}`}
                                  title="Editar mall"
                                  onClick={() => setDialogo({ tipo: "mall", mall: m })}
                                >
                                  {IC.editFila}
                                </button>
                              </>
                            ) : null}
                            <svg className="i cl-go" viewBox="0 0 24 24" aria-hidden="true">
                              <path d="m9 6 6 6-6 6" />
                            </svg>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="v-empty">
                      <b>No hay malls con esa búsqueda</b>
                      <span>Prueba con la comuna o parte del nombre.</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Paginador id="maPager" pagina={pag} porPagina={POR_PAGINA} total={lista.length} enPagina={vistos.length} onPagina={setPagina} />
        </section>
      </section>
      {dialogo ? <MallDialogos dialogo={dialogo} onCerrar={() => setDialogo(null)} aviso={aviso} /> : null}
      <Toast texto={toast} variante="panel" />
    </div>
  );
}
