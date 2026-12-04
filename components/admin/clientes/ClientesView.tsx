"use client";

// Lista de clientes: panel-operacion.html › section[data-view="clientes"] (renderClientes, clS).

import { useRecordado } from "@/lib/ui/filtro-recordado";
import { useMemo, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Toast, useToast } from "@/components/ui/Toast";
import { normV } from "@/components/admin/usuarios/comun";
import { plural } from "@/lib/ui/plural";
import { rutLimpio } from "@/lib/ui/formato";
import { puede, useReferencias } from "@/lib/ui/referencias";
import type { ResumenCliente } from "@/lib/data/clientes-ficha";
import type { Cliente } from "@/lib/types";
import SelectBuscable from "@/components/ui/SelectBuscable";
import ClienteHoja from "./ClienteHoja";
import { IC, Paginador, fmt } from "./comun";
import LogoCliente from "./LogoCliente";

type Tab = "activos" | "plan" | "sinloc" | "inactivos" | "todos";
type Orden = "locales" | "nombre" | "visita";
const POR_PAGINA = 25;
const VACIO: ResumenCliente = { activos: 0, inactivos: 0, malls: 0, ultimaVisita: null };

export default function ClientesView({
  clientes,
  resumen,
  logos = {},
}: {
  clientes: Cliente[];
  resumen: Record<number, ResumenCliente>;
  /** Marca de tiempo del logo de cada cliente que tiene uno (lib/data/cliente-logo.ts). */
  logos?: Record<number, string>;
}) {
  const router = useRouter();
  const ref = useReferencias();
  const { toast, aviso } = useToast();
  // Pestaña, búsqueda, orden y página se recuerdan: volver con ← desde una ficha los conserva.
  const [vista, setVista] = useRecordado("lista", { tab: "activos" as Tab, q: "", orden: "locales" as Orden, pagina: 1 });
  const { tab, q, orden, pagina } = vista;
  const setTab = (v: Tab) => setVista((x) => ({ ...x, tab: v }));
  const setQ = (v: string) => setVista((x) => ({ ...x, q: v }));
  const setOrden = (v: Orden) => setVista((x) => ({ ...x, orden: v }));
  const setPagina = (v: number) => setVista((x) => ({ ...x, pagina: v }));
  const [hoja, setHoja] = useState<{ cliente: Cliente | null } | null>(null);

  const de = (c: Cliente) => resumen[c.id] ?? VACIO;
  const act = clientes.filter((c) => c.activo);
  const locAct = act.reduce((a, c) => a + de(c).activos, 0);
  const sinLoc = act.filter((c) => !de(c).activos);
  const enPlan = act.filter((c) => c.planCalibracion === true);
  const verSucursales = puede(ref, "sucursales.ver");
  const editar = puede(ref, "clientes.editar");

  const lista = useMemo(() => {
    const qn = normV(q.trim());
    const qr = rutLimpio(q);
    const r = clientes.filter((c) => {
      const l = resumen[c.id] ?? VACIO;
      if (tab === "activos" && !c.activo) return false;
      if (tab === "inactivos" && c.activo) return false;
      if (tab === "plan" && !(c.activo && c.planCalibracion === true)) return false;
      if (tab === "sinloc" && !(c.activo && !l.activos)) return false;
      if (qn && !(normV(c.nombreFantasia).includes(qn) || normV(c.razonSocial).includes(qn) || (qr.length > 2 && rutLimpio(c.rut).includes(qr))))
        return false;
      return true;
    });
    const ultima = (c: Cliente) => resumen[c.id]?.ultimaVisita ?? "";
    const nombre = (a: Cliente, b: Cliente) => a.nombreFantasia.localeCompare(b.nombreFantasia, "es");
    r.sort(
      orden === "nombre"
        ? nombre
        : orden === "visita"
          ? (a, b) => ultima(b).localeCompare(ultima(a))
          : (a, b) => (resumen[b.id]?.activos ?? 0) - (resumen[a.id]?.activos ?? 0) || nombre(a, b)
    );
    return r;
  }, [clientes, resumen, tab, q, orden]);

  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
  const pag = Math.min(pagina, paginas);
  const vistos = lista.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA);
  const max = Math.max(1, ...clientes.map((c) => de(c).activos));

  const elegir = (t: Tab) => {
    setTab(t);
    setPagina(1);
  };
  const abrir = (e: MouseEvent, id: number) => {
    if ((e.target as HTMLElement).closest("a, button, input, select")) return;
    router.push(`/admin/clientes/${id}`);
  };

  const kpi = (l: string, v: string | number, n: string, t: Tab, marcar = true) => (
    <button type="button" className="pv-kpi cl-k" aria-pressed={marcar && tab === t} onClick={() => elegir(t)}>
      <span className="pv-k-l">{l}</span>
      <span className="pv-k-v num">{v}</span>
      <span className="pv-k-n">{n}</span>
    </button>
  );
  const tabs: [Tab, string, number][] = [
    ["activos", "Activos", act.length],
    ["plan", "En plan", enPlan.length],
    ["sinloc", "Sin locales", sinLoc.length],
    ["inactivos", "Inactivos", clientes.length - act.length],
    ["todos", "Todos", clientes.length],
  ];

  return (
    <div className="dmc pagina">
      <section className="wrap" aria-labelledby="clTitle">
        <header className="top">
          <div>
            <h1 id="clTitle">Clientes</h1>
            <p id="clSub">
              {plural(clientes.length, "cliente", "clientes")}, {locAct.toLocaleString("es-CL")} locales activos.
            </p>
          </div>
          {puede(ref, "clientes.crear") ? (
            <div className="v-actions">
              <button className="btn-pri" type="button" id="clNewBtn" onClick={() => setHoja({ cliente: null })}>
                {IC.plus}Nuevo cliente
              </button>
            </div>
          ) : null}
        </header>
        <section className="pv-strip cl-strip" id="clKpis" aria-label="Resumen de clientes">
          {kpi("Clientes activos", act.length, `${clientes.length - act.length} inactivos`, "activos")}
          {kpi(
            "Locales activos",
            locAct.toLocaleString("es-CL"),
            `${(locAct / Math.max(act.length, 1)).toFixed(1).replace(".", ",")} por cliente`,
            "activos",
            false
          )}
          {kpi("Sin locales", sinLoc.length, "Activos sin ninguna sucursal activa", "sinloc")}
          {kpi("En plan de calibración", enPlan.length, `de ${act.length} clientes activos`, "plan")}
        </section>
        <section className="v-card">
          <div className="v-bar">
            <div className="v-tabs" role="tablist" aria-label="Filtrar clientes" id="clTabs">
              {tabs.map(([k, l, n]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => elegir(k)}>
                  {l}
                  <span className="num">{n}</span>
                </button>
              ))}
            </div>
            <div className="v-tools">
              <label className="v-search">
                {IC.buscar}
                <span className="sr">Buscar cliente o RUT</span>
                <input
                  id="clQ"
                  type="search"
                  placeholder="Buscar cliente o RUT"
                  autoComplete="off"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPagina(1);
                  }}
                />
              </label>
              <label className="cl-sort">
                <span className="sr">Ordenar por</span>
                {/* Lista fija de 3: desplegable puro, con el tamaño del `<select>` de antes. */}
                <SelectBuscable
                  id="clSort"
                  valor={orden}
                  opciones={[
                    { v: "locales", t: "Más locales" },
                    { v: "nombre", t: "Nombre A–Z" },
                    { v: "visita", t: "Última visita" },
                  ]}
                  onChange={(v) => setOrden(v as Orden)}
                  buscar={false}
                  className="w-[9.5rem]!"
                />
              </label>
            </div>
          </div>
          <div className="v-table-wrap cl-wrap">
            <table className="vt cl-t">
              <thead>
                <tr>
                  <th scope="col">Cliente</th>
                  <th scope="col">Locales</th>
                  <th scope="col">Plan de calibración</th>
                  <th scope="col">Última visita</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="r">
                    <span className="sr">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody id="clRows">
                {vistos.length ? (
                  vistos.map((c) => {
                    const l = de(c);
                    return (
                      <tr key={c.id} className="v-row" onClick={(e) => abrir(e, c.id)}>
                        <td>
                          <span className="cl-who">
                            <LogoCliente clienteId={c.id} nombre={c.nombreFantasia} version={logos[c.id]} />
                            <span>
                              <Link className="cl-name" href={`/admin/clientes/${c.id}`}>
                                {c.nombreFantasia}
                              </Link>
                              <span className="sub">
                                {c.razonSocial}, <span className="num">{c.rut}</span>
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="cl-loc">
                          <b className="num">{l.activos}</b>
                          <span className="cl-locb">
                            <span className="pb-track">
                              <i style={{ width: `${(l.activos / max) * 100}%`, background: "var(--purple)" }} />
                            </span>
                            <span className="sub">
                              {l.activos ? `en ${plural(l.malls, "mall", "malls")}` : "Sin locales activos"}
                              {l.inactivos ? `, ${l.inactivos} inactivo${l.inactivos > 1 ? "s" : ""}` : ""}
                            </span>
                          </span>
                        </td>
                        <td>
                          {c.planCalibracion === true ? (
                            <span className="pill prog">En plan</span>
                          ) : c.planCalibracion === false ? (
                            <span className="muted">No</span>
                          ) : (
                            <span className="muted">Sin indicar</span>
                          )}
                        </td>
                        <td className="num muted">{l.ultimaVisita ? fmt(l.ultimaVisita) : "—"}</td>
                        <td>
                          <span className={`pill ${c.activo ? "ok" : "off"}`}>{c.activo ? "Activo" : "Inactivo"}</span>
                        </td>
                        <td className="r">
                          <span className="cl-acts">
                            {editar ? (
                              <button
                                className="icon-btn sm"
                                type="button"
                                aria-label={`Editar ${c.nombreFantasia}`}
                                title="Editar cliente"
                                onClick={() => setHoja({ cliente: c })}
                              >
                                {IC.editFila}
                              </button>
                            ) : null}
                            {verSucursales ? (
                              <Link
                                className="icon-btn sm"
                                href={`/admin/sucursales?cliente=${c.id}`}
                                aria-label={`Sucursales de ${c.nombreFantasia}`}
                                title="Sus sucursales"
                              >
                                {IC.tienda}
                              </Link>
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
                      <b>No hay clientes con esa búsqueda</b>
                      <span>Prueba con el nombre de fantasía, la razón social o el RUT.</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Paginador id="clPager" pagina={pag} porPagina={POR_PAGINA} total={lista.length} enPagina={vistos.length} onPagina={setPagina} />
        </section>
      </section>
      {hoja ? (
        <ClienteHoja
          cliente={hoja.cliente}
          otros={clientes}
          onCerrar={() => setHoja(null)}
          onGuardado={(texto) => {
            setHoja(null);
            aviso(texto);
            router.refresh();
          }}
        />
      ) : null}
      <Toast texto={toast} variante="panel" />
    </div>
  );
}
