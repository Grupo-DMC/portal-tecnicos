"use client";

// Alta masiva: panel-operacion.html › #mSucMass (smNew, smState, drawSm, smRefreshHead).
// Una lista numerada de sucursales plegables; nada se guarda hasta confirmar y
// entonces se crean todas juntas en una transacción (crearLoteSucursalesAction).

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { crearLoteSucursalesAction } from "@/app/actions/sucursales";
import SelectBuscable from "@/components/ui/SelectBuscable";
import SelectConAlta from "@/components/ui/SelectConAlta";
import { Capa, normV } from "@/components/admin/usuarios/comun";
import { buscarComuna, comunasOrdenadas, mapaComunas } from "@/lib/ui/comunas";
import { nombreLocal } from "@/lib/ui/nombre-local";
import { plural } from "@/lib/ui/plural";
import { useReferencias } from "@/lib/ui/referencias";
import { REGIONES, regionDeLista } from "@/lib/ui/regiones";
import { ICS, claveNombre, nombreConMall } from "./comun";

interface Item {
  uid: number;
  cli: string;
  marca: string;
  mall: string;
  nombre: string;
  codigo: string;
  direccion: string;
  comuna: string;
  region: string;
  open: boolean;
}
type Campo = "name" | "dir" | "com" | "cod";

let siguiente = 1;

export default function AltaMasivaHoja({
  clienteInicial,
  onCerrar,
  onCreadas,
  onAviso,
}: {
  clienteInicial: number | null;
  onCerrar: () => void;
  onCreadas: (texto: string) => void;
  onAviso: (texto: string) => void;
}) {
  const ref = useReferencias();
  const clientes = useMemo(
    () => ref.clientes.filter((c) => c.activo).sort((a, b) => a.nombreFantasia.localeCompare(b.nombreFantasia, "es")),
    [ref.clientes]
  );
  const malls = useMemo(() => ref.malls.filter((m) => m.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")), [ref.malls]);
  const comunas = useMemo(() => mapaComunas([...ref.malls, ...ref.sucursales]), [ref.malls, ref.sucursales]);
  const marcasDe = (cli: string) => ref.marcas.filter((m) => String(m.clienteId) === cli && m.activo);
  const clienteDe = (cli: string) => ref.clientes.find((c) => String(c.id) === cli);
  const mallDe = (id: string) => ref.malls.find((m) => String(m.id) === id);
  const marcaDe = (id: string) => ref.marcas.find((m) => String(m.id) === id);

  const smNew = (cli: string): Item => ({
    uid: siguiente++,
    cli,
    marca: String(marcasDe(cli)[0]?.id ?? ""),
    mall: "",
    nombre: "",
    codigo: "",
    direccion: "",
    comuna: "",
    region: "Metropolitana",
    open: true,
  });
  /**
   * Con mall, la dirección, la comuna y la región son las del mall. Se toman de las
   * referencias vigentes (no solo de lo copiado al elegirlo) para que un mall recién
   * creado desde la lista, que tarda un momento en llegar, igual se vea y se valide.
   */
  const conUbicacion = (it: Item): Item => {
    const m = mallDe(it.mall);
    return m ? { ...it, direccion: m.direccion || it.direccion, comuna: m.comuna || it.comuna, region: m.region ? regionDeLista(m.region) : it.region } : it;
  };
  const [items, setItems] = useState<Item[]>(() => [
    smNew(String(clienteInicial && clientes.some((c) => c.id === clienteInicial) ? clienteInicial : (clientes[0]?.id ?? ""))),
  ]);
  const [intento, setIntento] = useState(false);
  const [delServidor, setDelServidor] = useState<{ uid: number; error: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const enfocar = useRef<string | null>(null);

  useEffect(() => {
    if (!enfocar.current) return;
    document.getElementById(enfocar.current)?.focus();
    enfocar.current = null;
  });

  const vistos = items.map(conUbicacion);

  /** El nombre con que queda guardada: con mall lo arma el sistema. */
  function nombreFinal(it: Item): string {
    const fant = clienteDe(it.cli)?.nombreFantasia ?? "";
    const m = mallDe(it.mall);
    return m ? nombreLocal({ cliente: fant, marca: marcaDe(it.marca)?.nombre, sucursal: "", mall: m.nombre }) : it.nombre.trim();
  }

  /** smState: suValidate más «Está repetida en esta carga.». */
  function smState(it: Item): Partial<Record<Campo, string>> {
    const fant = clienteDe(it.cli)?.nombreFantasia ?? "";
    const nombre = nombreFinal(it);
    const clave = claveNombre(nombre, fant);
    const e: Partial<Record<Campo, string>> = {};
    if (!nombre) e.name = "Escribe el nombre o elige un mall.";
    else if (ref.sucursales.some((x) => String(x.clienteId) === it.cli && claveNombre(x.nombre, fant) === clave))
      e.name = "Este cliente ya tiene una sucursal con ese nombre.";
    else if (vistos.some((x) => x !== it && x.cli === it.cli && nombreFinal(x) && claveNombre(nombreFinal(x), fant) === clave))
      e.name = "Está repetida en esta carga.";
    if (!it.mall && !it.direccion.trim()) e.dir = "Sin mall, escribe la dirección de la calle.";
    if (!it.comuna.trim()) e.com = "Escribe la comuna.";
    const cod = normV(it.codigo.trim());
    if (cod) {
      const otra = ref.sucursales.find((x) => normV(x.codigo) === cod);
      if (otra)
        e.cod =
          String(otra.clienteId) === it.cli
            ? "Ese código ya lo usa otra sucursal del cliente."
            : `Ese código ya lo usa otra sucursal (${clienteDe(String(otra.clienteId))?.nombreFantasia ?? "de otro cliente"}).`;
      else if (vistos.some((x) => x !== it && normV(x.codigo.trim()) === cod)) e.cod = "Ese código está repetido en esta carga.";
    }
    if (delServidor?.uid === it.uid && !Object.keys(e).length) e.name = delServidor.error;
    return e;
  }

  const estados = vistos.map(smState);
  const listas = estados.filter((e) => !Object.keys(e).length).length;

  function cambiar(uid: number, cambio: Partial<Item>) {
    setDelServidor((d) => (d?.uid === uid ? null : d));
    setItems((xs) => xs.map((x) => (x.uid === uid ? { ...x, ...cambio } : x)));
  }
  function elegirCliente(it: Item, cli: string) {
    cambiar(it.uid, { cli, marca: String(marcasDe(cli)[0]?.id ?? "") });
  }
  function elegirMall(it: Item, mall: string) {
    const m = mallDe(mall);
    const fant = clienteDe(it.cli)?.nombreFantasia ?? "";
    cambiar(
      it.uid,
      m
        ? {
            mall,
            direccion: m.direccion,
            comuna: m.comuna,
            region: m.region ? regionDeLista(m.region) : it.region,
            nombre: nombreConMall(fant, marcaDe(it.marca)?.nombre, m.nombre),
          }
        : { mall, nombre: it.mall ? "" : it.nombre, direccion: it.mall ? "" : it.direccion }
    );
  }
  function elegirMarca(it: Item, marca: string) {
    const m = mallDe(it.mall);
    const fant = clienteDe(it.cli)?.nombreFantasia ?? "";
    cambiar(it.uid, { marca, ...(m ? { nombre: nombreConMall(fant, marcaDe(marca)?.nombre, m.nombre) } : null) });
  }
  function elegirComuna(it: Item, comuna: string) {
    const r = buscarComuna(comunas, comuna);
    cambiar(it.uid, { comuna, ...(r ? { region: r.region } : null) });
  }
  function agregar() {
    const prev = items[items.length - 1];
    const nuevo = { ...smNew(prev.cli), marca: prev.marca, region: prev.region };
    enfocar.current = `sm-n${items.length}`;
    setItems((xs) => [...xs.map((x) => ({ ...x, open: false })), nuevo]);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setIntento(true);
    const malas = items.map((_, i) => i).filter((i) => Object.keys(estados[i]).length);
    if (malas.length) {
      setItems((xs) => xs.map((x, i) => ({ ...x, open: malas.includes(i) })));
      onAviso(`Faltan datos en ${plural(malas.length, "sucursal", "sucursales")}. Revisa las marcadas.`);
      requestAnimationFrame(() => document.querySelector("#smList .sm-it:not(.ok)")?.scrollIntoView({ block: "center" }));
      return;
    }
    const filas = vistos.map((it) => {
      const m = mallDe(it.mall);
      return {
        clienteId: Number(it.cli),
        marcaId: Number(it.marca),
        mallId: m ? m.id : null,
        nombre: nombreFinal(it),
        codigo: it.codigo.trim() || null,
        direccion: m?.direccion || it.direccion.trim(),
        comuna: it.comuna.trim(),
        region: it.region,
      };
    });
    if (filas.some((f) => !f.marcaId)) {
      onAviso("Uno de los clientes no tiene marcas: agrégale una en su ficha.");
      return;
    }
    setGuardando(true);
    const r = await crearLoteSucursalesAction(filas);
    setGuardando(false);
    if (!r.ok) {
      if (r.fila !== undefined && items[r.fila]) {
        const uid = items[r.fila].uid;
        setDelServidor({ uid, error: r.error });
        setItems((xs) => xs.map((x) => ({ ...x, open: x.uid === uid })));
        requestAnimationFrame(() => document.querySelector(`#smList .sm-it[data-uid="${uid}"]`)?.scrollIntoView({ block: "center" }));
      }
      onAviso(r.fila !== undefined ? `No se creó ninguna. Sucursal ${r.fila + 1}: ${r.error}` : r.error);
      return;
    }
    onCreadas(`${plural(r.creadas, "sucursal creada", "sucursales creadas")}.`);
  }

  return (
    <Capa id="mSucMass" clase="sheet" tituloId="mSucMassT" onCerrar={onCerrar}>
      <form className="m-form" id="smForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mSucMassT">Alta masiva</h2>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <ol className="sm-list" id="smList">
            {vistos.map((it, i) => {
              const er = estados[i];
              const ok = !Object.keys(er).length;
              const c = clienteDe(it.cli);
              const fant = c?.nombreFantasia ?? "";
              const ml = mallDe(it.mall);
              // Con mall el nombre lo arma el sistema: se recalcula con lo vigente (marca o mall recién creados).
              const nombreCampo = ml ? nombreConMall(fant, marcaDe(it.marca)?.nombre, ml.nombre) : it.nombre;
              const nombre = nombreCampo.trim();
              const marcas = marcasDe(it.cli);
              const inv = (k: Campo) => (intento && er[k] ? true : undefined);
              return (
                <li key={it.uid} className={`sm-it${ok ? " ok" : ""}`} data-i={i} data-uid={it.uid}>
                  <div className="sm-h">
                    <button type="button" className="sm-tg" aria-expanded={it.open} onClick={() => cambiar(it.uid, { open: !it.open })}>
                      {ICS.flecha}
                      <span className="sm-n num">{i + 1}</span>
                      <span>
                        <b>{nombre ? `${fant}, ${nombre}` : `Sucursal ${i + 1}`}</b>
                        <small>{ok ? `${ml ? ml.nombre : "A la calle"}, ${it.comuna.trim()}` : Object.values(er)[0]}</small>
                      </span>
                    </button>
                    <span className={`sm-st${ok ? " ok" : ""}`}>{ok ? "Lista" : "Falta completar"}</span>
                    {items.length > 1 ? (
                      <button
                        type="button"
                        className="icon-btn sm"
                        aria-label={`Quitar sucursal ${i + 1}`}
                        onClick={() => setItems((xs) => xs.filter((x) => x.uid !== it.uid))}
                      >
                        ✕
                      </button>
                    ) : null}
                  </div>
                  <div className="sm-b" hidden={!it.open}>
                    <div className="g2">
                      <div className="fr">
                        <label htmlFor={`sm-c${i}`}>Cliente</label>
                        <SelectConAlta
                          id={`sm-c${i}`}
                          valor={it.cli}
                          onChange={(cli) => elegirCliente(it, cli)}
                          opciones={clientes.map((x) => ({ v: String(x.id), t: x.nombreFantasia }))}
                          placeholder="Elige el cliente"
                          alta="cliente"
                        />
                        <p className="hint">
                          Ya tiene {plural(ref.sucursales.filter((x) => String(x.clienteId) === it.cli).length, "sucursal", "sucursales")}.
                        </p>
                      </div>
                      <div className="fr">
                        <label htmlFor={`sm-m${i}`}>Marca</label>
                        <SelectConAlta
                          id={`sm-m${i}`}
                          valor={it.marca}
                          onChange={(marca) => elegirMarca(it, marca)}
                          opciones={marcas.map((m) => ({ v: String(m.id), t: m.nombre }))}
                          placeholder="Elige la marca"
                          alta="marca"
                          clienteId={it.cli}
                        />
                      </div>
                      <div className="fr">
                        <label htmlFor={`sm-l${i}`}>
                          Mall <span className="opt">opcional</span>
                        </label>
                        <SelectConAlta
                          id={`sm-l${i}`}
                          valor={it.mall}
                          onChange={(mall) => elegirMall(it, mall)}
                          opciones={[{ v: "", t: "Sin mall (a la calle)" }, ...malls.map((m) => ({ v: String(m.id), t: m.nombre }))]}
                          alta="mall"
                        />
                      </div>
                      <div className="fr">
                        <label htmlFor={`sm-n${i}`}>Nombre de la sucursal</label>
                        <input
                          className="input"
                          id={`sm-n${i}`}
                          autoComplete="off"
                          readOnly={Boolean(ml)}
                          title={ml ? "Lo toma del mall" : undefined}
                          aria-invalid={inv("name")}
                          value={nombreCampo}
                          onChange={(e) => cambiar(it.uid, { nombre: e.target.value })}
                        />
                      </div>
                      <div className="fr">
                        <label htmlFor={`sm-d${i}`}>Dirección</label>
                        <input
                          className="input"
                          id={`sm-d${i}`}
                          autoComplete="off"
                          placeholder={ml ? "La del mall" : "Calle y número"}
                          readOnly={Boolean(ml)}
                          aria-invalid={inv("dir")}
                          value={it.direccion}
                          onChange={(e) => cambiar(it.uid, { direccion: e.target.value })}
                        />
                      </div>
                      <div className="fr">
                        <label htmlFor={`sm-k${i}`}>
                          Código interno <span className="opt">opcional</span>
                        </label>
                        <input
                          className="input"
                          id={`sm-k${i}`}
                          autoComplete="off"
                          placeholder="MS-118"
                          aria-invalid={inv("cod")}
                          value={it.codigo}
                          onChange={(e) => cambiar(it.uid, { codigo: e.target.value })}
                        />
                      </div>
                      <div className="fr">
                        <label htmlFor={`sm-o${i}`}>Comuna</label>
                        <input
                          className="input"
                          id={`sm-o${i}`}
                          autoComplete="off"
                          list="suComList"
                          readOnly={Boolean(ml)}
                          aria-invalid={inv("com")}
                          value={it.comuna}
                          onChange={(e) => elegirComuna(it, e.target.value)}
                          onBlur={() => {
                            const r = buscarComuna(comunas, it.comuna);
                            if (r && r.comuna !== it.comuna) cambiar(it.uid, { comuna: r.comuna });
                          }}
                        />
                      </div>
                      <div className="fr">
                        <label htmlFor={`sm-r${i}`}>Región</label>
                        <SelectBuscable
                          id={`sm-r${i}`}
                          disabled={Boolean(ml)}
                          valor={it.region}
                          onChange={(region) => cambiar(it.uid, { region })}
                          opciones={REGIONES.map((r) => ({ v: r, t: r }))}
                        />
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <button className="sm-add" type="button" id="smAdd" onClick={agregar}>
            {ICS.plus}Agregar otra sucursal
          </button>
        </div>
        <footer className="m-foot">
          <span className="sm-sum" id="smSum">
            {listas} de {plural(items.length, "lista", "listas")}
          </span>
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="smSubmit" disabled={guardando}>
            {items.length > 1 ? `Crear ${items.length} sucursales` : "Crear sucursal"}
          </button>
        </footer>
        <datalist id="suComList">
          {comunasOrdenadas(comunas).map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </form>
    </Capa>
  );
}
