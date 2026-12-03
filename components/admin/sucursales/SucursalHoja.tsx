"use client";

// Nueva y Editar sucursal: panel-operacion.html › #mSuc (openSucForm, sfSyncCli, sfAutoName, sfLockLoc, suValidate).
// Se comparte: lo abre «Crear uno nuevo en este mall» de Malls con el cliente y el mall ya puestos.

import { useEffect, useMemo, useState, type FormEvent } from "react";
import DatePicker from "@/components/ui/DatePicker";
import SelectBuscable from "@/components/ui/SelectBuscable";
import SelectConAlta from "@/components/ui/SelectConAlta";
import { guardarSucursalAction } from "@/app/actions/maestros";
import { Capa, Msg, normV, telFmt } from "@/components/admin/usuarios/comun";
import { plural } from "@/lib/ui/plural";
import { claveNombre, corto, nombreConMall } from "./comun";
import { buscarComuna, comunasOrdenadas, mapaComunas } from "@/lib/ui/comunas";
import { problemaDeBaja } from "@/lib/ui/estado-activo";
import { dmyAIso, hoyISO, isoADmy } from "@/lib/ui/fecha";
import { nombreLocal } from "@/lib/ui/nombre-local";
import { useReferencias } from "@/lib/ui/referencias";
import { REGIONES, regionDeLista } from "@/lib/ui/regiones";
import type { Sucursal } from "@/lib/types";

type Campo = "name" | "dir" | "com" | "cod" | "tel" | "gar" | "why";
const SIN_ERR: Record<Campo, string> = { name: "", dir: "", com: "", cod: "", tel: "", gar: "", why: "" };
const IDS: Record<Campo, string> = { name: "scName", dir: "scDir", com: "scCom", cod: "scCod", tel: "scTel", gar: "scGar", why: "scWhy" };

/** Lo que el formulario devuelve al guardar: lo justo para mostrar la tienda antes de que se recarguen los datos. */
export interface SucursalGuardada {
  id: number;
  clienteId: number;
  marcaId: number;
  mallId: number | null;
  nombre: string;
  direccion: string;
  comuna: string;
  region: string;
  activo: boolean;
}

/** «+56 9 1234 5678» → «9 1234 5678» para el campo; lo que no tenga 9 dígitos va tal cual. */
function telEnCampo(guardado: string | null | undefined): string {
  const d = String(guardado ?? "").replace(/^\s*\+\s*56/, "").replace(/\D/g, "");
  return d ? telFmt(d) : "";
}

export default function SucursalHoja({
  sucursal,
  clienteInicial,
  mallInicial,
  onCerrar,
  onGuardado,
}: {
  /** null = Nueva sucursal. */
  sucursal: Sucursal | null;
  clienteInicial?: number | null;
  /** Si viene, la sucursal nace en ese mall con su ubicación. */
  mallInicial?: number | null;
  onCerrar: () => void;
  onGuardado: (texto: string, guardada: SucursalGuardada) => void;
}) {
  const ref = useReferencias();
  const s = sucursal;
  const clientes = useMemo(
    () => ref.clientes.filter((c) => c.activo || c.id === s?.clienteId).sort((a, b) => a.nombreFantasia.localeCompare(b.nombreFantasia, "es")),
    [ref.clientes, s?.clienteId]
  );
  const malls = useMemo(
    () =>
      ref.malls
        .filter((m) => m.activo || m.id === s?.mallId || m.id === mallInicial)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    [ref.malls, s?.mallId, mallInicial]
  );
  const comunas = useMemo(() => mapaComunas([...ref.malls, ...ref.sucursales]), [ref.malls, ref.sucursales]);
  const marcasDe = (cid: string) => ref.marcas.filter((m) => String(m.clienteId) === cid && (m.activo || m.id === s?.marcaId));
  const mallDe = (id: string) => ref.malls.find((m) => String(m.id) === id);
  const clienteDe = (id: string) => ref.clientes.find((c) => String(c.id) === id);

  const [v, setV] = useState(() => {
    const cli = String(s?.clienteId ?? clienteInicial ?? clientes[0]?.id ?? "");
    const mall = s ? String(s.mallId ?? "") : String(mallInicial ?? "");
    const ml = mallDe(mall);
    const marca = String(s?.marcaId ?? marcasDe(cli)[0]?.id ?? "");
    const fant = clienteDe(cli)?.nombreFantasia ?? "";
    return {
      cli,
      marca,
      mall,
      nombre: ml ? nombreConMall(fant, ref.marcas.find((m) => String(m.id) === marca)?.nombre, ml.nombre) : s ? corto(s.nombre, fant) : "",
      dir: s?.direccion ?? ml?.direccion ?? "",
      com: s?.comuna ?? ml?.comuna ?? "",
      reg: regionDeLista(s?.region || ml?.region || "Metropolitana"),
      cod: s?.codigo ?? "",
      tel: telEnCampo(s?.telefono),
      inst: s?.fechaInstalacion ?? "",
      rem: s?.remota === true ? "si" : s?.remota === false ? "no" : "",
      gar: s?.garantiaMeses ? String(s.garantiaMeses) : "",
      plan: s?.planCalibracion === true ? "si" : "",
      activo: s?.activo ?? true,
      why: s?.motivoInactivo ?? "",
      notas: s?.notas ?? "",
    };
  });
  const [err, setErr] = useState(SIN_ERR);
  const [guardando, setGuardando] = useState(false);
  /** Mall elegido que todavía no está en `ref.malls` (se acaba de crear desde la lista). */
  const [mallPend, setMallPend] = useState("");

  const cliente = clienteDe(v.cli);
  const enPlan = cliente?.planCalibracion === true;
  const ml = mallDe(v.mall);
  const bloq = { dir: Boolean(ml?.direccion), com: Boolean(ml?.comuna), reg: Boolean(ml?.region) };

  /**
   * sfAutoName. Con mall el nombre es «Marca, Mall» y queda fijo: el sistema
   * renombra toda tienda de mall a «Cliente · Marca · Mall»
   * (sincronizarNombresDeSucursales), así que lo que se ve es lo que se guarda.
   */
  function conNombre(x: typeof v): typeof v {
    const m = mallDe(x.mall);
    const fant = clienteDe(x.cli)?.nombreFantasia ?? "";
    return m ? { ...x, nombre: nombreConMall(fant, ref.marcas.find((mk) => String(mk.id) === x.marca)?.nombre, m.nombre) } : x;
  }
  const poner = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  /** Lo mismo para los desplegables, que entregan el valor y no el evento. */
  const fijar = (k: keyof typeof v) => (valor: string) => setV((x) => ({ ...x, [k]: valor }));
  const limpiar = (...cs: Campo[]) => setErr((e) => ({ ...e, ...Object.fromEntries(cs.map((c) => [c, ""])) }));

  const mallLlego = mallPend && String(ml?.id) === mallPend ? ml : undefined;
  useEffect(() => {
    if (!mallLlego) return;
    setMallPend("");
    setV((x) =>
      x.mall !== String(mallLlego.id)
        ? x
        : {
            ...x,
            dir: mallLlego.direccion || x.dir,
            com: mallLlego.comuna || x.com,
            reg: mallLlego.region ? regionDeLista(mallLlego.region) : x.reg,
          }
    );
    setErr((e) => ({ ...e, dir: "", com: "" }));
  }, [mallLlego]);

  function elegirCliente(cli: string) {
    setV((x) => conNombre({ ...x, cli, marca: String(marcasDe(cli)[0]?.id ?? "") }));
  }
  function elegirMall(mall: string) {
    const m = mallDe(mall);
    // Un mall recién creado tarda un momento en llegar a las referencias: su ubicación se copia entonces.
    setMallPend(mall && !m ? mall : "");
    setV((x) =>
      conNombre({
        ...x,
        mall,
        ...(m ? { dir: m.direccion || x.dir, com: m.comuna || x.com, reg: m.region ? regionDeLista(m.region) : x.reg } : null),
        // Al sacarla del mall, el nombre propuesto ya no sirve.
        ...(!m && mallDe(x.mall) ? { nombre: "" } : null),
      })
    );
    if (m) limpiar("dir", "com");
  }
  function elegirComuna(com: string) {
    const r = buscarComuna(comunas, com);
    setV((x) => ({ ...x, com, ...(r ? { reg: r.region } : null) }));
    limpiar("com");
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const fant = cliente?.nombreFantasia ?? "";
    const marca = ref.marcas.find((m) => String(m.id) === v.marca);
    const escrito = v.nombre.trim();
    const nombre = ml ? nombreLocal({ cliente: fant, marca: marca?.nombre, sucursal: "", mall: ml.nombre }) : escrito;
    const tel = v.tel.replace(/\s/g, "");
    const cod = v.cod.trim();
    const gar = v.gar.trim();
    const clave = claveNombre(nombre, fant);
    const dupNombre = ref.sucursales.some((x) => x.id !== s?.id && String(x.clienteId) === v.cli && claveNombre(x.nombre, fant) === clave);
    const dupCod = cod ? ref.sucursales.find((x) => x.id !== s?.id && normV(x.codigo) === normV(cod)) : undefined;
    const nuevos: Record<Campo, string> = {
      name: !escrito ? "Escribe el nombre o elige un mall." : dupNombre ? "Este cliente ya tiene una sucursal con ese nombre." : "",
      dir: !ml && !v.dir.trim() ? "Sin mall, escribe la dirección de la calle." : "",
      com: !v.com.trim() ? "Escribe la comuna." : "",
      cod: dupCod
        ? String(dupCod.clienteId) === v.cli
          ? "Ese código ya lo usa otra sucursal del cliente."
          : `Ese código ya lo usa otra sucursal (${clienteDe(String(dupCod.clienteId))?.nombreFantasia ?? "de otro cliente"}).`
        : "",
      tel: tel && !/^\d{9}$/.test(tel) ? "Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789)." : "",
      gar: gar && !(/^\d{1,3}$/.test(gar) && Number(gar) <= 120) ? "Usa un número de meses entre 0 y 120." : "",
      // El motivo de la baja lo exige la base (migración 039): la demo no lo tiene.
      why: problemaDeBaja(v.activo, v.why, "la sucursal") ?? "",
    };
    setErr(nuevos);
    const primero = (Object.keys(nuevos) as Campo[]).find((k) => nuevos[k]);
    if (primero) {
      document.getElementById(IDS[primero])?.scrollIntoView({ block: "center" });
      return;
    }
    if (!marca) return setErr((x) => ({ ...x, name: "Este cliente no tiene marcas: agrégale una en su ficha." }));
    const datos = {
      clienteId: Number(v.cli),
      marcaId: marca.id,
      mallId: ml ? ml.id : null,
      nombre,
      codigo: cod || null,
      direccion: ml?.direccion || v.dir.trim(),
      comuna: v.com.trim(),
      region: v.reg,
      telefono: tel ? `+56 ${telFmt(tel)}` : null,
      activo: v.activo,
      motivoInactivo: v.activo ? null : v.why.trim(),
      notas: v.notas.trim() || null,
      fechaInstalacion: v.inst || null,
      remota: v.rem === "si" ? true : v.rem === "no" ? false : null,
      garantiaMeses: gar && Number(gar) > 0 ? Number(gar) : null,
      // Con el cliente en plan, lo de la tienda se conserva: vuelve a mandar si el cliente sale del plan.
      planCalibracion: enPlan ? (s?.planCalibracion ?? null) : v.plan === "si" ? true : s && s.planCalibracion === null ? null : false,
    };
    setGuardando(true);
    const res = await guardarSucursalAction(s?.id ?? null, datos);
    setGuardando(false);
    if (!res.ok || !res.id) {
      const msg = res.error ?? "No se pudo guardar.";
      const campo: Campo = /código/i.test(msg)
        ? "cod"
        : /tel[eé]fono|\+56/i.test(msg)
          ? "tel"
          : /direcci/i.test(msg)
            ? "dir"
            : /motivo|desactiva/i.test(msg)
              ? "why"
              : "name";
      setErr((x) => ({ ...x, [campo]: msg }));
      document.getElementById(IDS[campo])?.scrollIntoView({ block: "center" });
      return;
    }
    const visible = corto(nombre, fant);
    onGuardado(s ? `${visible} actualizada.` : `Sucursal ${visible} creada para ${fant}.`, {
      id: res.id,
      clienteId: datos.clienteId,
      marcaId: datos.marcaId,
      mallId: datos.mallId,
      nombre,
      direccion: datos.direccion,
      comuna: datos.comuna,
      region: datos.region,
      activo: datos.activo,
    });
  }

  const props = (k: Campo) => ({
    className: "input",
    id: IDS[k],
    autoComplete: "off",
    "aria-invalid": err[k] ? true : undefined,
    "aria-describedby": err[k] ? `${IDS[k]}Msg` : undefined,
  });
  const marcas = marcasDe(v.cli);
  const yaTiene = ref.sucursales.filter((x) => String(x.clienteId) === v.cli && x.id !== s?.id).length;

  return (
    <Capa id="mSuc" clase="sheet" tituloId="mSucT" onCerrar={onCerrar}>
      <form className="m-form" id="sfForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mSucT">{s ? "Editar sucursal" : "Nueva sucursal"}</h2>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <section className="sec">
            <h3>Cliente y marca</h3>
            <div className="g2">
              <div className="fr">
                <label htmlFor="scCli">Cliente</label>
                <SelectConAlta
                  id="scCli"
                  valor={v.cli}
                  onChange={elegirCliente}
                  opciones={clientes.map((c) => ({ v: String(c.id), t: c.nombreFantasia }))}
                  placeholder="Elige el cliente"
                  alta="cliente"
                />
                <p className="hint" id="scCliHint">
                  Ya tiene {plural(yaTiene, "sucursal", "sucursales")}.
                </p>
              </div>
              <div className="fr">
                <label htmlFor="scMarca">Marca</label>
                <SelectConAlta
                  id="scMarca"
                  valor={v.marca}
                  onChange={(marca) => setV((x) => conNombre({ ...x, marca }))}
                  opciones={marcas.map((m) => ({ v: String(m.id), t: m.nombre }))}
                  placeholder="Elige la marca"
                  alta="marca"
                  clienteId={v.cli}
                />
              </div>
            </div>
          </section>
          <section className="sec">
            <h3>Ubicación</h3>
            <div className="g2">
              <div className="fr">
                <label htmlFor="scMall">
                  Mall <span className="opt">opcional</span>
                </label>
                <SelectConAlta
                  id="scMall"
                  valor={v.mall}
                  onChange={elegirMall}
                  opciones={[{ v: "", t: "Sin mall (a la calle)" }, ...malls.map((m) => ({ v: String(m.id), t: m.nombre }))]}
                  alta="mall"
                />
              </div>
              <div className="fr">
                <label htmlFor="scName">Nombre de la sucursal</label>
                <input
                  {...props("name")}
                  readOnly={Boolean(ml)}
                  title={ml ? "Lo toma del mall" : undefined}
                  value={conNombre(v).nombre}
                  onChange={(e) => {
                    poner("nombre")(e);
                    limpiar("name");
                  }}
                />
                <Msg id="scNameMsg" texto={err.name} />
              </div>
            </div>
            <div className="fr">
              <label htmlFor="scDir">Dirección</label>
              <input
                {...props("dir")}
                placeholder="Calle y número"
                readOnly={bloq.dir}
                title={bloq.dir ? "La toma del mall" : undefined}
                value={v.dir}
                onChange={poner("dir")}
              />
              <Msg id="scDirMsg" texto={err.dir} />
            </div>
            <div className="g2">
              <div className="fr">
                <label htmlFor="scCom">Comuna</label>
                <input
                  {...props("com")}
                  list="suComList"
                  readOnly={bloq.com}
                  value={v.com}
                  onChange={(e) => elegirComuna(e.target.value)}
                  onBlur={() => {
                    const r = buscarComuna(comunas, v.com);
                    if (r && r.comuna !== v.com) setV((x) => ({ ...x, com: r.comuna }));
                  }}
                />
                <Msg id="scComMsg" texto={err.com} />
              </div>
              <div className="fr">
                <label htmlFor="scReg">Región</label>
                <SelectBuscable
                  id="scReg"
                  disabled={bloq.reg}
                  valor={v.reg}
                  onChange={fijar("reg")}
                  opciones={REGIONES.map((r) => ({ v: r, t: r }))}
                />
              </div>
              <div className="fr">
                <label htmlFor="scCod">
                  Código interno <span className="opt">opcional</span>
                </label>
                <input {...props("cod")} placeholder="MS-118" value={v.cod} onChange={poner("cod")} />
                <Msg id="scCodMsg" texto={err.cod} />
              </div>
              <div className="fr">
                <label htmlFor="scTel">
                  Teléfono <span className="opt">opcional</span>
                </label>
                <div className="phone">
                  <span>+56</span>
                  <input {...props("tel")} inputMode="numeric" placeholder="9 1234 5678" value={v.tel} onChange={poner("tel")} />
                </div>
                <Msg id="scTelMsg" texto={err.tel} />
              </div>
            </div>
          </section>
          <section className="sec">
            <h3>Instalación y planes</h3>
            <div className="g2">
              <div className="fr">
                <label htmlFor="scInst">
                  Fecha de instalación <span className="opt">opcional</span>
                </label>
                <DatePicker
                  modo="single"
                  id="scInst"
                  valor={isoADmy(v.inst)}
                  maximo={isoADmy(hoyISO())}
                  actividad={false}
                  onChange={(d) => setV((x) => ({ ...x, inst: dmyAIso(d) }))}
                />
              </div>
              <div className="fr">
                <label htmlFor="scRem">
                  Es remota <span className="opt">opcional</span>
                </label>
                <SelectBuscable
                  id="scRem"
                  valor={v.rem}
                  onChange={fijar("rem")}
                  opciones={[
                    { v: "", t: "Sin indicar" },
                    { v: "si", t: "Sí" },
                    { v: "no", t: "No" },
                  ]}
                  buscar={false}
                />
              </div>
              <div className="fr">
                <label htmlFor="scGar">
                  Garantía propia, en meses <span className="opt">opcional</span>
                </label>
                <input {...props("gar")} inputMode="numeric" placeholder="12" value={v.gar} onChange={poner("gar")} />
                <Msg id="scGarMsg" texto={err.gar} />
              </div>
              <div className="fr">
                <label htmlFor="scPlan">En plan de calibración</label>
                {enPlan ? (
                  <SelectBuscable
                    id="scPlan"
                    disabled
                    valor="cliente"
                    onChange={() => undefined}
                    opciones={[{ v: "cliente", t: "Sí, por el plan de su cliente" }]}
                    buscar={false}
                  />
                ) : (
                  <SelectBuscable
                    id="scPlan"
                    valor={v.plan}
                    onChange={fijar("plan")}
                    opciones={[
                      { v: "", t: "No" },
                      { v: "si", t: "Sí, por cuenta propia" },
                    ]}
                    buscar={false}
                  />
                )}
              </div>
            </div>
          </section>
          <section className="sec">
            <h3>Estado y notas</h3>
            <div className="seg2" role="radiogroup" aria-label="Estado de la sucursal">
              <label>
                <input type="radio" name="scEst" value="activa" checked={v.activo} onChange={() => setV((x) => ({ ...x, activo: true }))} />
                <span>Activa</span>
              </label>
              <label>
                <input type="radio" name="scEst" value="inactiva" checked={!v.activo} onChange={() => setV((x) => ({ ...x, activo: false }))} />
                <span>Inactiva</span>
              </label>
            </div>
            {v.activo ? null : (
              <div className="fr">
                <label htmlFor="scWhy">Motivo</label>
                <input {...props("why")} placeholder="Ej.: cerró el local" value={v.why} onChange={poner("why")} />
                <Msg id="scWhyMsg" texto={err.why} />
              </div>
            )}
            <div className="fr">
              <label htmlFor="scNotas">Notas</label>
              <textarea
                className="input ta"
                id="scNotas"
                rows={3}
                placeholder="Lo que conviene saber de esta tienda"
                value={v.notas}
                onChange={poner("notas")}
              />
            </div>
          </section>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="scSubmit" disabled={guardando}>
            {s ? "Guardar cambios" : "Crear sucursal"}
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
