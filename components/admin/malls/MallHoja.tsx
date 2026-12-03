"use client";

// Nuevo y Editar mall: panel-operacion.html › #mMall (openMallForm y su submit). Va como panel derecho angosto.

import { useMemo, useState, type FormEvent } from "react";
import { guardarMallAction } from "@/app/actions/maestros";
import { Capa, Msg, normV } from "@/components/admin/usuarios/comun";
import SelectBuscable from "@/components/ui/SelectBuscable";
import { buscarComuna, comunasOrdenadas, mapaComunas } from "@/lib/ui/comunas";
import { problemaDeBaja } from "@/lib/ui/estado-activo";
import { plural } from "@/lib/ui/plural";
import { useReferencias } from "@/lib/ui/referencias";
import { REGIONES, regionDeLista } from "@/lib/ui/regiones";
import type { Mall } from "@/lib/types";

type Campo = "name" | "dir" | "com" | "why";
const SIN_ERR: Record<Campo, string> = { name: "", dir: "", com: "", why: "" };
const IDS: Record<Campo, string> = { name: "mfName", dir: "mfDir", com: "mfCom", why: "mfWhy" };

export default function MallHoja({
  mall,
  onCerrar,
  onGuardado,
}: {
  /** null = Nuevo mall. */
  mall: Mall | null;
  onCerrar: () => void;
  onGuardado: (texto: string, id: number) => void;
}) {
  const ref = useReferencias();
  const m = mall;
  const comunas = useMemo(() => mapaComunas([...ref.malls, ...ref.sucursales]), [ref.malls, ref.sucursales]);
  const tiendas = m ? ref.sucursales.filter((s) => s.mallId === m.id) : [];
  const activas = tiendas.filter((s) => s.activo).length;
  const [v, setV] = useState({
    nombre: m?.nombre ?? "",
    dir: m?.direccion ?? "",
    com: m?.comuna ?? "",
    reg: regionDeLista(m?.region || "Metropolitana"),
    activo: m?.activo ?? true,
    why: m?.motivoInactivo ?? "",
  });
  const [err, setErr] = useState(SIN_ERR);
  /** La segunda confirmación al desactivar un mall con tiendas activas (#mfProp de la demo). */
  const [confirmar, setConfirmar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const poner = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const nombre = v.nombre.trim();
    const direccion = v.dir.trim();
    const comuna = v.com.trim();
    const nuevos: Record<Campo, string> = {
      name: !nombre
        ? "Escribe el nombre del mall."
        : ref.malls.some((x) => x.id !== m?.id && normV(x.nombre) === normV(nombre))
          ? "Ya existe un mall con ese nombre."
          : "",
      dir: !direccion ? "Escribe la dirección: sus tiendas la usan." : "",
      com: !comuna ? "Escribe la comuna." : "",
      // El motivo de la baja lo exige la base (migración 039): la demo no lo tiene.
      why: problemaDeBaja(v.activo, v.why, "el mall") ?? "",
    };
    setErr(nuevos);
    const primero = (Object.keys(nuevos) as Campo[]).find((k) => nuevos[k]);
    if (primero) {
      document.getElementById(IDS[primero])?.focus();
      return;
    }
    if (m && m.activo && !v.activo && activas && !confirmar) {
      setConfirmar(true);
      return;
    }
    setGuardando(true);
    const res = await guardarMallAction(m?.id ?? null, {
      nombre,
      direccion,
      comuna,
      region: v.reg,
      activo: v.activo,
      motivoInactivo: v.activo ? null : v.why.trim(),
    });
    setGuardando(false);
    if (!res.ok || !res.id) {
      const msg = res.error ?? "No se pudo guardar.";
      if (/motivo|desactiva/i.test(msg)) setErr((x) => ({ ...x, why: msg }));
      else setErr((x) => ({ ...x, name: msg }));
      return;
    }
    onGuardado(m ? `${nombre} actualizado.` : `${nombre} creado. Ahora agrégale sus tiendas.`, res.id);
  }

  const props = (k: Campo) => ({
    className: "input",
    id: IDS[k],
    autoComplete: "off",
    "aria-invalid": err[k] ? true : undefined,
    "aria-describedby": err[k] ? `${IDS[k]}Msg` : undefined,
  });

  return (
    <Capa id="mMall" clase="sheet" tituloId="mMallT" onCerrar={onCerrar}>
      <form className="m-form" id="maForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mMallT">{m ? "Editar mall" : "Nuevo mall"}</h2>
            {m && tiendas.length ? (
              <p className="m-sub" id="mMallSub">
                Si cambias la dirección, comuna o región, también cambia en sus {plural(tiendas.length, "tienda", "tiendas")}.
              </p>
            ) : null}
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <div className="fr">
            <label htmlFor="mfName">Nombre del mall</label>
            <input {...props("name")} placeholder="Mall Plaza Vespucio" value={v.nombre} onChange={poner("nombre")} />
            <Msg id="mfNameMsg" texto={err.name} />
          </div>
          <div className="fr">
            <label htmlFor="mfDir">Dirección</label>
            <input {...props("dir")} placeholder="Av. Vicuña Mackenna 7110" value={v.dir} onChange={poner("dir")} />
            <Msg id="mfDirMsg" texto={err.dir} />
          </div>
          <div className="g2">
            <div className="fr">
              <label htmlFor="mfCom">Comuna</label>
              <input
                {...props("com")}
                list="suComList"
                placeholder="La Florida"
                value={v.com}
                onChange={(e) => {
                  const com = e.target.value;
                  const r = buscarComuna(comunas, com);
                  setV((x) => ({ ...x, com, ...(r ? { reg: r.region } : null) }));
                }}
                // «maipu» queda como «Maipú»: la comuna se guarda escrita como en la lista.
                onBlur={() => {
                  const r = buscarComuna(comunas, v.com);
                  if (r && r.comuna !== v.com) setV((x) => ({ ...x, com: r.comuna }));
                }}
              />
              <Msg id="mfComMsg" texto={err.com} />
            </div>
            <div className="fr">
              <label htmlFor="mfReg">Región</label>
              <SelectBuscable
                id="mfReg"
                valor={v.reg}
                onChange={(reg) => poner("reg")({ target: { value: reg } })}
                opciones={REGIONES.map((r) => ({ v: r, t: r }))}
              />
            </div>
          </div>
          <div className="seg2" role="radiogroup" aria-label="Estado del mall">
            <label>
              <input
                type="radio"
                name="mfEst"
                value="activo"
                checked={v.activo}
                onChange={() => {
                  setV((x) => ({ ...x, activo: true }));
                  setConfirmar(false);
                }}
              />
              <span>Activo</span>
            </label>
            <label>
              <input type="radio" name="mfEst" value="inactivo" checked={!v.activo} onChange={() => setV((x) => ({ ...x, activo: false }))} />
              <span>Inactivo</span>
            </label>
          </div>
          {v.activo ? null : (
            <div className="fr">
              <label htmlFor="mfWhy">Motivo</label>
              <input {...props("why")} placeholder="Ej.: cerró el centro comercial" value={v.why} onChange={poner("why")} />
              <Msg id="mfWhyMsg" texto={err.why} />
            </div>
          )}
          <p className="hint" id="mfProp" role="alert" hidden={!confirmar}>
            {confirmar
              ? `Ojo: tiene ${plural(activas, "tienda activa", "tiendas activas")}. Las tiendas siguen activas; solo el mall deja de ofrecerse al crear sucursales. Presiona de nuevo para confirmar.`
              : ""}
          </p>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="mfSubmit" disabled={guardando}>
            {m ? "Guardar cambios" : "Crear mall"}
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
