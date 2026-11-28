"use client";

// Lista de sucursales: panel-operacion.html › section[data-view="sucursales"]
// (renderSucursales, suMatch, suFillFilters, suS, SU_F0). Filtra y pagina el
// servidor (listaSucursalesAction), de a 20.

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { useAtajoBuscar, useBusquedaServidor } from "@/lib/ui/busqueda";
import { useRecordado } from "@/lib/ui/filtro-recordado";
import { SkFilas } from "@/components/ui/Skeleton";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Toast, useToast } from "@/components/ui/Toast";
import { listaSucursalesAction } from "@/app/actions/sucursales";
import { Paginador, IC as ICC } from "@/components/admin/clientes/comun";
import { plural } from "@/lib/ui/plural";
import { puede, useReferencias } from "@/lib/ui/referencias";
import { REGIONES, regionCorta } from "@/lib/ui/regiones";
import { FILTRO_SUCURSALES_INICIAL, POR_PAGINA_SUCURSALES, type FiltroSucursales } from "@/lib/ui/sucursales";
import type { IndicadoresSucursales, OpcionesFiltroSucursales, PaginaSucursales } from "@/lib/data/sucursales-ficha";
import SucursalHoja from "./SucursalHoja";
import AltaMasivaHoja from "./AltaMasivaHoja";
import { ICS, corto } from "./comun";

type Filtros = Omit<FiltroSucursales, "pagina" | "q">;
type Kpi = "" | "act" | "plan" | "gar" | "rem";

const SU_F0 = (): Filtros => ({ ...FILTRO_SUCURSALES_INICIAL });
const LBL: Record<keyof Filtros, string> = {
  cliente: "Cliente",
  mall: "Mall",
  region: "Región",
  comuna: "Comuna",
  gar: "Garantía",
  rem: "Remota",
  plan: "Plan",
  est: "Estado",
};
const MESES3 = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** «2027-11-14» → «nov 2027». */
const mesAnio = (iso: string) => `${MESES3[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export default function SucursalesView({
  inicial,
  indicadores: indInicial,
  opciones,
  clienteInicial,
}: {
  inicial: PaginaSucursales;
  indicadores: IndicadoresSucursales;
  opciones: OpcionesFiltroSucursales;
  clienteInicial: string;
}) {
  const router = useRouter();
  const ref = useReferencias();
  const { toast, aviso } = useToast();
  // Búsqueda, filtros, indicador y página se recuerdan por pestaña: volver con ← desde una ficha los conserva.
  const [lista, setLista] = useRecordado(`lista:${clienteInicial}`, {
    q: "",
    f: { ...SU_F0(), cliente: clienteInicial } as Filtros,
    kpi: "" as Kpi,
    pagina: 1,
  });
  const { q, f, kpi, pagina } = lista;
  const setQ = (v: string) => setLista((x) => ({ ...x, q: v, pagina: 1 }));
  const setPagina = (n: number) => setLista((x) => ({ ...x, pagina: n }));
  const [panel, setPanel] = useState<Filtros | null>(null);
  const [version, setVersion] = useState(0);
  const [hoja, setHoja] = useState<{ tipo: "suc"; id: number | null } | { tipo: "masiva" } | null>(null);
  const buscador = useRef<HTMLInputElement>(null);
  const primerFiltro = useRef<HTMLSelectElement>(null);

  // Cada cambio pide la página al servidor; la búsqueda espera 250 ms y aborta el pedido anterior (lib/ui/busqueda).
  const { datos, lento } = useBusquedaServidor({
    params: { ...f, q, pagina },
    inicial: useMemo(() => ({ pagina: inicial, indicadores: indInicial }), [inicial, indInicial]),
    version,
    pedir: async (p) => {
      const r = await listaSucursalesAction(p);
      if (r.ok) return { pagina: r.pagina, indicadores: r.indicadores };
      aviso(r.error);
      return undefined;
    },
  });
  const pag = datos.pagina;
  const ind = datos.indicadores;

  // «/» lleva al buscador, como en la demo.
  useAtajoBuscar(buscador, !hoja);

  useEffect(() => {
    if (panel) primerFiltro.current?.focus();
    // Solo al abrir el panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel !== null]);

  const crear = puede(ref, "sucursales.crear");
  const editar = puede(ref, "sucursales.editar");
  const nombreCliente = (id: string) => opciones.clientes.find((c) => String(c.id) === id)?.nombre ?? "";
  const nombreMall = (id: string) => (id === "calle" ? "A la calle" : (opciones.malls.find((m) => String(m.id) === id)?.nombre ?? ""));
  const valor = (k: keyof Filtros, v: string) =>
    k === "cliente"
      ? nombreCliente(v)
      : k === "mall"
        ? nombreMall(v)
        : k === "gar" || k === "rem" || k === "plan"
          ? v === "si"
            ? "Sí"
            : "No"
          : k === "est"
            ? v === "activa"
              ? "Activas"
              : "Inactivas"
            : k === "region"
              ? regionCorta(v)
              : v;
  const chips = (Object.entries(f) as [keyof Filtros, string][]).filter(([k, v]) => v && !(k === "est" && v === "activa"));

  function aplicar(sig: Filtros, k: Kpi = "") {
    setLista((x) => ({ ...x, f: sig, kpi: k, pagina: 1 }));
  }
  function tocarKpi(k: Exclude<Kpi, "">) {
    const key: Kpi = kpi === k ? "" : k;
    const sig = SU_F0();
    if (key === "plan") sig.plan = "si";
    if (key === "gar") sig.gar = "si";
    if (key === "rem") sig.rem = "si";
    aplicar(sig, key);
  }
  function quitar(k: keyof Filtros | "*") {
    if (k === "*") {
      setQ("");
      aplicar(SU_F0());
    } else aplicar({ ...f, [k]: k === "est" ? "activa" : "" });
  }
  function verResultados(e: FormEvent) {
    e.preventDefault();
    if (panel) aplicar(panel);
    setPanel(null);
  }
  const abrir = (e: MouseEvent, id: number) => {
    if ((e.target as HTMLElement).closest("a, button, input, select")) return;
    router.push(`/admin/sucursales/${id}`);
  };
  function hecho(texto: string) {
    setHoja(null);
    aviso(texto);
    setVersion((x) => x + 1);
    router.refresh();
  }

  const k = (l: string, v: number, n: string, key: Exclude<Kpi, "">) => (
    <button type="button" className="pv-kpi cl-k" data-sukpi={key} aria-pressed={kpi === key} onClick={() => tocarKpi(key)}>
      <span className="pv-k-l">{l}</span>
      <span className="pv-k-v num">{v}</span>
      <span className="pv-k-n">{n}</span>
    </button>
  );
  const sel = (id: string, key: keyof Filtros, opts: [string, string][], refSel?: React.Ref<HTMLSelectElement>) => (
    <select
      className="input"
      id={id}
      ref={refSel}
      value={panel?.[key] ?? ""}
      onChange={(e) => setPanel((p) => (p ? { ...p, [key]: e.target.value } : p))}
    >
      {opts.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  );
  const suHoja = hoja?.tipo === "suc" ? (hoja.id === null ? null : (ref.sucursales.find((s) => s.id === hoja.id) ?? null)) : null;

  return (
    <div className="dmc pagina">
      <section className="wrap" aria-labelledby="suTitle">
        <header className="top">
          <div>
            <h1 id="suTitle">Sucursales</h1>
            <p id="suSub">
              {plural(ind.activas, "sucursal activa", "sucursales activas")} de {plural(ind.clientes, "cliente", "clientes")}, en{" "}
              {ind.malls} malls.
            </p>
          </div>
          {crear ? (
            <div className="v-actions">
              <button className="btn-out" type="button" id="suMassBtn" onClick={() => setHoja({ tipo: "masiva" })}>
                {ICS.lineas}Alta masiva
              </button>
              <button className="btn-pri" type="button" id="suNewBtn" onClick={() => setHoja({ tipo: "suc", id: null })}>
                {ICS.plus}Nueva sucursal
              </button>
            </div>
          ) : null}
        </header>

        <section className="pv-strip su-strip" id="suKpis" aria-label="Resumen de sucursales">
          {k("Activas", ind.activas, plural(ind.inactivas, "inactiva", "inactivas"), "act")}
          {k("En plan de calibración", ind.plan, "Por su cliente o por cuenta propia", "plan")}
          {k("Con garantía vigente", ind.garantia, "Según instalación y meses de garantía", "gar")}
          {k("Remotas", ind.remotas, "Marcadas como remotas en su ficha", "rem")}
        </section>

        <section className="v-card">
          <div className="v-bar">
            <label className="v-search su-search">
              {ICC.buscar}
              <span className="sr">Buscar sucursal, comuna, mall o código</span>
              <input
                id="suQ"
                ref={buscador}
                type="search"
                placeholder="Buscar sucursal, comuna, mall, código…"
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <kbd aria-hidden="true">/</kbd>
            </label>
            <div className="v-tools">
              <span className="pb-count num" id="suCount">
                {plural(pag.total, "sucursal", "sucursales")}
              </span>
              <button
                className={`v-fbtn${chips.length ? " on" : ""}`}
                type="button"
                id="suFiltersBtn"
                aria-expanded={panel !== null}
                aria-controls="suFilters"
                onClick={() => setPanel((p) => (p ? null : { ...f }))}
              >
                {ICS.filtros}Filtros
                <span className="v-fbadge" id="suFiltersN" hidden={!chips.length}>
                  {chips.length || ""}
                </span>
              </button>
            </div>
          </div>

          <form className="v-filters" id="suFilters" hidden={panel === null} noValidate onSubmit={verResultados}>
            <div className="v-fgrid su-fgrid">
              <div className="fr">
                <label htmlFor="sfCliente">Cliente</label>
                {sel("sfCliente", "cliente", [["", "Todos"], ...opciones.clientes.map((c): [string, string] => [String(c.id), c.nombre])], primerFiltro)}
              </div>
              <div className="fr">
                <label htmlFor="sfMall">Mall</label>
                {sel("sfMall", "mall", [["", "Todos"], ["calle", "A la calle (sin mall)"], ...opciones.malls.map((m): [string, string] => [String(m.id), m.nombre])])}
              </div>
              <div className="fr">
                <label htmlFor="sfRegion">Región</label>
                {sel("sfRegion", "region", [["", "Todas"], ...REGIONES.map((r): [string, string] => [r, regionCorta(r)])])}
              </div>
              <div className="fr">
                <label htmlFor="sfComuna">Comuna</label>
                {sel("sfComuna", "comuna", [["", "Todas"], ...opciones.comunas.map((c): [string, string] => [c, c])])}
              </div>
              <div className="fr">
                <label htmlFor="sfGar">En garantía</label>
                {sel("sfGar", "gar", [
                  ["", "Todas"],
                  ["si", "Con garantía vigente"],
                  ["no", "Sin garantía vigente"],
                ])}
              </div>
              <div className="fr">
                <label htmlFor="sfRem">Remota</label>
                {sel("sfRem", "rem", [
                  ["", "Todas"],
                  ["si", "Remotas"],
                  ["no", "No remotas"],
                ])}
              </div>
              <div className="fr">
                <label htmlFor="sfPlan">Plan de calibración</label>
                {sel("sfPlan", "plan", [
                  ["", "Todas"],
                  ["si", "En plan"],
                  ["no", "Fuera del plan"],
                ])}
              </div>
              <div className="fr">
                <label htmlFor="sfEst">Estado</label>
                {sel("sfEst", "est", [
                  ["activa", "Activas"],
                  ["inactiva", "Inactivas"],
                  ["", "Todas"],
                ])}
              </div>
            </div>
            <div className="v-fbtns">
              <button
                className="btn-out sm"
                type="button"
                id="sfClear"
                onClick={() => {
                  aplicar(SU_F0());
                  setPanel(null);
                }}
              >
                Limpiar
              </button>
              <button className="btn-pri sm" type="submit">
                Ver resultados
              </button>
            </div>
          </form>

          <div className="v-active" id="suActive" hidden={!chips.length}>
            {chips.map(([key, v]) => (
              <span className="fchip" key={key}>
                {LBL[key]}: {valor(key, v)}
                <button type="button" aria-label={`Quitar filtro ${LBL[key]}`} onClick={() => quitar(key)}>
                  ✕
                </button>
              </span>
            ))}
            {chips.length ? (
              <button className="link" type="button" onClick={() => quitar("*")}>
                Quitar todos
              </button>
            ) : null}
          </div>

          <div className="v-table-wrap su-wrap" aria-busy={lento}>
            <table className="vt su-t">
              <thead>
                <tr>
                  <th scope="col">Sucursal</th>
                  <th scope="col">Ubicación</th>
                  <th scope="col">Comuna</th>
                  <th scope="col">Código</th>
                  <th scope="col">Detalle</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="r">
                    <span className="sr">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody id="suRows">
                {lento ? (
                  <SkFilas columnas={7} filas={Math.min(10, Math.max(3, pag.filas.length))} />
                ) : pag.filas.length ? (
                  pag.filas.map((t) => {
                    const nombre = corto(t.nombre, t.cliente);
                    const href = `/admin/sucursales/${t.id}`;
                    const tags = [
                      t.plan !== "no" ? (
                        <span key="cal" className="su-tag cal">
                          Calibración{t.plan === "cliente" ? ", por cliente" : ""}
                        </span>
                      ) : null,
                      t.garantiaHasta ? (
                        <span key="gar" className="su-tag gar">
                          Garantía hasta {mesAnio(t.garantiaHasta)}
                        </span>
                      ) : null,
                      t.remota ? (
                        <span key="rem" className="su-tag rem">
                          Remota
                        </span>
                      ) : null,
                    ].filter(Boolean);
                    return (
                      <tr key={t.id} className="v-row" data-href={href} onClick={(e) => abrir(e, t.id)}>
                        <td>
                          <Link className="cl-name su-name" href={href}>
                            {nombre}
                          </Link>
                          <span className="sub">
                            {t.cliente}
                            {t.marca !== t.cliente ? `, ${t.marca}` : ""}
                          </span>
                        </td>
                        <td>
                          <span className="su-dir" title={t.direccion}>
                            {t.direccion}
                          </span>
                          {t.mall ? (
                            <span className="sub su-loc">{nombre.includes(t.mall) ? "Dentro del mall" : t.mall}</span>
                          ) : (
                            <span className="sub su-loc calle">A la calle</span>
                          )}
                        </td>
                        <td>
                          {t.comuna}
                          <span className="sub">{regionCorta(t.region)}</span>
                        </td>
                        <td className="num">{t.codigo ? <span className="su-cod">{t.codigo}</span> : <span className="muted">—</span>}</td>
                        <td>
                          <span className="su-tags">{tags.length ? tags : <span className="muted">—</span>}</span>
                        </td>
                        <td>
                          <span className={`pill ${t.activo ? "ok" : "off"}`}>{t.activo ? "Activa" : "Inactiva"}</span>
                        </td>
                        <td className="r">
                          <span className="cl-acts">
                            {editar ? (
                              <button
                                className="icon-btn sm"
                                type="button"
                                data-suedit={t.id}
                                aria-label={`Editar ${nombre}`}
                                title="Editar sucursal"
                                onClick={() => setHoja({ tipo: "suc", id: t.id })}
                              >
                                {ICS.lapiz}
                              </button>
                            ) : null}
                            {ICS.ir}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="v-empty">
                      <b>No hay sucursales con esa búsqueda</b>
                      <span>Prueba con la comuna, el mall o el código.</span>
                      <button className="btn-out sm" type="button" onClick={() => quitar("*")}>
                        Quitar filtros
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Paginador
            id="suPager"
            pagina={pag.pagina}
            porPagina={POR_PAGINA_SUCURSALES}
            total={pag.total}
            enPagina={pag.filas.length}
            onPagina={setPagina}
          />
        </section>
      </section>

      {hoja?.tipo === "suc" ? (
        <SucursalHoja
          sucursal={suHoja}
          clienteInicial={f.cliente ? Number(f.cliente) : null}
          onCerrar={() => setHoja(null)}
          onGuardado={(texto) => hecho(texto)}
        />
      ) : null}
      {hoja?.tipo === "masiva" ? (
        <AltaMasivaHoja clienteInicial={f.cliente ? Number(f.cliente) : null} onCerrar={() => setHoja(null)} onCreadas={hecho} onAviso={aviso} />
      ) : null}
      <Toast texto={toast} variante="panel" />
    </div>
  );
}
