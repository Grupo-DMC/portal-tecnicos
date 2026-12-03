"use client";

// Agregar o quitar tiendas: panel-operacion.html › #mMallT2 (openMallTiendas, drawMt y su submit).
// Nada se guarda hasta confirmar. El estado vive en quien lo abre: así sobrevive a «Crear uno nuevo en este mall».

import { useMemo, useState, type FormEvent } from "react";
import { guardarTiendasMallAction } from "@/app/actions/maestros";
import { Capa, normV } from "@/components/admin/usuarios/comun";
import SelectBuscable from "@/components/ui/SelectBuscable";
import SelectConAlta from "@/components/ui/SelectConAlta";
import { mono, sinCliente } from "@/components/admin/clientes/comun";
import { plural } from "@/lib/ui/plural";
import { puede, useReferencias } from "@/lib/ui/referencias";
import type { Mall } from "@/lib/types";

/** Lo mínimo de una sucursal para este panel. */
export interface TiendaLigera {
  id: number;
  clienteId: number;
  mallId?: number | null;
  nombre: string;
  direccion: string;
  comuna: string;
}

export interface EstadoTiendas {
  agregar: number[];
  quitar: number[];
  porPalabra: boolean;
  palabra: string;
  /** El cliente elegido en «Cliente»; "" = el primero. */
  cliente: string;
}

export const ESTADO_TIENDAS_INICIAL: EstadoTiendas = { agregar: [], quitar: [], porPalabra: false, palabra: "", cliente: "" };

export default function TiendasMallHoja({
  mall,
  estado,
  onEstado,
  creadas,
  onNueva,
  onCerrar,
  onGuardado,
}: {
  mall: Mall;
  estado: EstadoTiendas;
  onEstado: (e: EstadoTiendas) => void;
  /** Sucursales recién creadas desde aquí, por si los datos todavía no se recargan. */
  creadas: TiendaLigera[];
  onNueva: (clienteId: number | null) => void;
  onCerrar: () => void;
  onGuardado: (texto: string) => void;
}) {
  const ref = useReferencias();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const m = mall;
  const add = useMemo(() => new Set(estado.agregar), [estado.agregar]);
  const rm = useMemo(() => new Set(estado.quitar), [estado.quitar]);
  const poner = (p: Partial<EstadoTiendas>) => onEstado({ ...estado, ...p });

  const todas = useMemo(() => {
    const porId = new Map<number, TiendaLigera>(ref.sucursales.map((s) => [s.id, s]));
    for (const c of creadas) if (!porId.has(c.id)) porId.set(c.id, c);
    return [...porId.values()];
  }, [ref.sucursales, creadas]);
  const fant = (cid: number) => ref.clientes.find((c) => c.id === cid)?.nombreFantasia ?? "—";
  const corto = (t: TiendaLigera) => sinCliente(t.nombre, fant(t.clienteId));
  const mallDe = (id: number | null | undefined) => (id ? (ref.malls.find((x) => x.id === id)?.nombre ?? "otro mall") : "");
  /** ¿Está en otro mall? Las de este mall que se van a quitar no cuentan: volver a agregarlas deshace el quitar. */
  const enOtro = (t: TiendaLigera) => Boolean(t.mallId) && t.mallId !== m.id;
  const dentro = (t: TiendaLigera) => (t.mallId === m.id && !rm.has(t.id)) || add.has(t.id);

  const clientes = useMemo(() => {
    const con = new Set(todas.map((t) => t.clienteId));
    return ref.clientes.filter((c) => con.has(c.id)).sort((a, b) => a.nombreFantasia.localeCompare(b.nombreFantasia, "es"));
  }, [ref.clientes, todas]);
  const cliId = estado.cliente || String(clientes[0]?.id ?? "");
  const libres = todas.filter((t) => String(t.clienteId) === cliId && !dentro(t)).sort((a, b) => corto(a).localeCompare(corto(b), "es"));
  const nOtro = libres.filter(enOtro).length;

  const q = normV(estado.palabra.trim());
  const resultados =
    estado.porPalabra && q.length >= 2
      ? todas.filter((t) => !dentro(t) && [t.nombre, t.comuna, fant(t.clienteId)].some((x) => normV(x).includes(q))).slice(0, 8)
      : [];
  const enMall = todas.filter(dentro).sort((a, b) => fant(a.clienteId).localeCompare(fant(b.clienteId), "es") || corto(a).localeCompare(corto(b), "es"));
  const cambios = add.size + rm.size;
  const resumen = cambios
    ? [add.size ? `${add.size} por agregar` : "", rm.size ? `${rm.size} por quitar` : ""].filter(Boolean).join(", ")
    : "Sin cambios";

  /** Elegir una tienda libre: si estaba por quitarse, se deshace; si no, se agrega. */
  function elegir(id: number) {
    if (rm.has(id)) poner({ quitar: estado.quitar.filter((x) => x !== id) });
    else poner({ agregar: [...estado.agregar, id] });
  }
  function sacar(id: number) {
    if (add.has(id)) poner({ agregar: estado.agregar.filter((x) => x !== id) });
    else poner({ quitar: [...estado.quitar, id] });
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!cambios) return;
    setGuardando(true);
    setError("");
    const res = await guardarTiendasMallAction(
      m.id,
      enMall.map((t) => t.id)
    );
    setGuardando(false);
    if (!res.ok) return setError(res.error ?? "No se pudo guardar.");
    const a = add.size;
    const r = rm.size;
    onGuardado(
      `${m.nombre}: ${[a ? plural(a, "tienda agregada", "tiendas agregadas") : "", r ? plural(r, "tienda quitada", "tiendas quitadas") : ""]
        .filter(Boolean)
        .join(", ")}.`
    );
  }

  return (
    <Capa id="mMallT2" clase="sheet" tituloId="mtTitle" onCerrar={onCerrar}>
      <form className="m-form" id="mtForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mtTitle">{m.nombre}</h2>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <section className="sec">
            <h3>Agregar tiendas</h3>
            <label className="mini-check">
              <input type="checkbox" id="mtByWord" checked={estado.porPalabra} onChange={(e) => poner({ porPalabra: e.target.checked })} /> Buscar por
              palabra en todas las sucursales
            </label>
            <div className="g2" id="mtByCli" hidden={estado.porPalabra}>
              <div className="fr">
                <label htmlFor="mtCli">Cliente</label>
                <SelectConAlta
                  id="mtCli"
                  valor={cliId}
                  onChange={(cliente) => poner({ cliente })}
                  opciones={clientes.map((c) => ({ v: String(c.id), t: c.nombreFantasia }))}
                  placeholder="Elige el cliente"
                  alta="cliente"
                />
              </div>
              <div className="fr">
                <label htmlFor="mtAdd">Agregar tienda</label>
                {/* Siempre vuelve a «Elige…»: lo elegido pasa a la lista de abajo y deja de ser una opción. */}
                <SelectBuscable
                  id="mtAdd"
                  valor=""
                  onChange={(id) => {
                    if (id) elegir(Number(id));
                  }}
                  opciones={libres.map((t) => ({
                    v: String(t.id),
                    t: `${corto(t)}${enOtro(t) ? ` (ya está en ${mallDe(t.mallId)})` : ""}`,
                    d: enOtro(t),
                  }))}
                  placeholder="Elige y se agrega al mall…"
                />
                <p className="hint" id="mtAddHint">
                  {libres.length
                    ? nOtro
                      ? `${plural(nOtro, "tienda está", "tiendas están")} en otro mall: primero hay que quitarlas de allá.`
                      : ""
                    : "Todas sus tiendas ya están en este mall."}
                </p>
              </div>
            </div>
            <div className="fr" id="mtWordBox" hidden={!estado.porPalabra}>
              <label htmlFor="mtWord">Buscar sucursal</label>
              <input
                className="input"
                id="mtWord"
                type="search"
                placeholder="Nombre, cliente o comuna"
                autoComplete="off"
                value={estado.palabra}
                onChange={(e) => poner({ palabra: e.target.value })}
              />
              <ul className="mt-res" id="mtRes">
                {q.length < 2 ? (
                  <li className="mt-hint">Escribe al menos 2 letras.</li>
                ) : resultados.length ? (
                  resultados.map((t) => (
                    <li key={t.id}>
                      <button type="button" data-mtpick={t.id} disabled={enOtro(t)} onClick={() => elegir(t.id)}>
                        <span>
                          <span>
                            <b>{fant(t.clienteId)}</b>, {corto(t)}
                          </span>
                          <small>
                            {enOtro(t) ? `Ya está en ${mallDe(t.mallId)}` : t.mallId === m.id ? "Por quitar de este mall" : `A la calle, ${t.comuna}`}
                          </small>
                        </span>
                        {enOtro(t) ? null : <span className="mt-plus">Agregar</span>}
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="mt-hint">No hay sucursales con esa palabra.</li>
                )}
              </ul>
            </div>
            {puede(ref, "sucursales.crear") ? (
              <button className="mt-new" type="button" id="mtNew" onClick={() => onNueva(estado.porPalabra ? null : Number(cliId) || null)}>
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                <span>
                  <b>¿No está el local?</b> Crear uno nuevo en este mall
                </span>
              </button>
            ) : null}
          </section>
          <section className="sec">
            <h3>
              En este mall <span className="cc" id="mtN">{enMall.length}</span>
            </h3>
            <ul className="mt-list" id="mtList">
              {enMall.length ? (
                enMall.map((t) => (
                  <li key={t.id} className={add.has(t.id) ? "new" : undefined}>
                    <span className="cl-mono xs" aria-hidden="true">
                      {mono(fant(t.clienteId))}
                    </span>
                    <span>
                      <b>
                        {fant(t.clienteId)}, {corto(t)}
                      </b>
                      <small>{add.has(t.id) ? "Se agrega al guardar" : t.direccion}</small>
                    </span>
                    <button className="icon-btn sm" type="button" data-mtrm={t.id} aria-label={`Quitar ${t.nombre} del mall`} onClick={() => sacar(t.id)}>
                      ✕
                    </button>
                  </li>
                ))
              ) : (
                <li className="mt-empty">Este mall todavía no tiene tiendas. Elige el cliente y ve agregando sus sucursales.</li>
              )}
            </ul>
          </section>
          {error ? (
            <p className="msg" role="alert">
              <span>{error}</span>
            </p>
          ) : null}
        </div>
        <footer className="m-foot">
          <span className="sm-sum" id="mtSum">
            {resumen}
          </span>
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="mtSubmit" disabled={!cambios || guardando}>
            Guardar tiendas
          </button>
        </footer>
      </form>
    </Capa>
  );
}
