"use client";

// «Nuevo rol», «Editar rol …» y «Permisos del técnico en el celular»: #mRol de panel-operacion.html.

import { useState, type FormEvent } from "react";
import { guardarPermisosCelularAction, guardarRolAction } from "@/app/actions/maestros";
import { MODULOS, MODULOS_CELULAR, PERMISOS_DEL_EDITOR, TODOS_LOS_PERMISOS_CELULAR, VER, type ModuloPermiso } from "@/lib/permisos";
import { plural } from "@/lib/ui/plural";
import type { Rol } from "@/lib/types";
import { Capa, Msg, normV } from "./comun";

/** El rol que se edita, uno nuevo (null) o los permisos del celular. */
export type EdicionRol = { tipo: "rol"; rol: Rol | null } | { tipo: "celular" };

export default function RolHoja({
  edicion,
  roles,
  permisosCelular,
  cuentasTecnico,
  onCerrar,
  onHecho,
  onAviso,
}: {
  edicion: EdicionRol;
  roles: Rol[];
  permisosCelular: string[];
  /** Cuántas cuentas de técnico heredan los permisos del celular. */
  cuentasTecnico: number;
  onCerrar: () => void;
  onHecho: (texto: string) => void;
  onAviso: (texto: string) => void;
}) {
  const movil = edicion.tipo === "celular";
  const rol = edicion.tipo === "rol" ? edicion.rol : null;
  const [nombre, setNombre] = useState(rol?.nombre ?? "");
  const [desc, setDesc] = useState(rol?.descripcion ?? "");
  const [sel, setSel] = useState<Set<string>>(() => new Set(movil ? permisosCelular : rol ? rol.permisos : ["panel.ver"]));
  const [errNombre, setErrNombre] = useState("");
  const [guardando, setGuardando] = useState(false);

  const modulos: ModuloPermiso[] = movil ? MODULOS_CELULAR : MODULOS;
  const total = movil ? TODOS_LOS_PERMISOS_CELULAR.length : PERMISOS_DEL_EDITOR.length;
  const universo = movil ? TODOS_LOS_PERMISOS_CELULAR : PERMISOS_DEL_EDITOR;
  const marcados = universo.filter((p) => sel.has(p)).length;

  function alternar(m: ModuloPermiso, accion: string, marcar: boolean) {
    const k = `${m.clave}.${accion}`;
    const s = new Set(sel);
    if (movil) {
      if (marcar) s.add(k);
      else s.delete(k);
    } else if (marcar) {
      // Marcar cualquier acción marca también «Ver».
      s.add(k);
      s.add(`${m.clave}.${VER}`);
    } else if (accion === VER) {
      // Sin «Ver» el módulo no se abre: se va entero.
      for (const p of [...s]) if (p.startsWith(`${m.clave}.`)) s.delete(p);
    } else s.delete(k);
    setSel(s);
  }

  function alternarModulo(m: ModuloPermiso) {
    const ks = m.acciones.map((a) => `${m.clave}.${a.clave}`);
    const todas = ks.every((k) => sel.has(k));
    const s = new Set(sel);
    ks.forEach((k) => (todas ? s.delete(k) : s.add(k)));
    setSel(s);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (movil) {
      const permisos = TODOS_LOS_PERMISOS_CELULAR.filter((p) => sel.has(p));
      setGuardando(true);
      const res = await guardarPermisosCelularAction(permisos);
      setGuardando(false);
      if (!res.ok) return onAviso(res.error ?? "No se pudo guardar.");
      return onHecho(`Permisos del celular guardados: ${permisos.length} de ${TODOS_LOS_PERMISOS_CELULAR.length}.`);
    }
    const n = nombre.trim();
    const errorNombre =
      n.length < 3
        ? "Escribe el nombre del rol."
        : [...roles.filter((r) => r.id !== rol?.id).map((r) => r.nombre), "Administrador", "Técnico"].some((x) => normV(x) === normV(n))
          ? "Ya hay un rol con ese nombre."
          : "";
    setErrNombre(errorNombre);
    if (errorNombre) {
      document.getElementById("rlName")?.focus();
      return;
    }
    if (!PERMISOS_DEL_EDITOR.some((p) => sel.has(p))) return onAviso("Marca al menos un permiso.");
    // Lo que el rol ya tenía de módulos que salieron del menú se conserva tal cual.
    const permisos = [...sel];
    setGuardando(true);
    const res = await guardarRolAction(rol?.id ?? null, { nombre: n, descripcion: desc.trim() || null, permisos });
    setGuardando(false);
    if (!res.ok) {
      const error = res.error ?? "No se pudo guardar.";
      if (/nombre/i.test(error)) setErrNombre(error);
      else onAviso(error);
      return;
    }
    onHecho(rol ? `Rol ${n} guardado.` : `Rol ${n} creado. Asígnalo en Cuentas.`);
  }

  const titulo = movil ? "Permisos del técnico en el celular" : rol ? `Editar rol ${rol.nombre}` : "Nuevo rol";
  const sub = movil
    ? `Lo heredan las ${plural(cuentasTecnico, "cuenta", "cuentas")} de técnico.`
    : rol
      ? `Lo tienen ${plural(rol.usuarios, "cuenta", "cuentas")}. El cambio corre de inmediato.`
      : null;

  return (
    <Capa id="mRol" clase="sheet" tituloId="mRolT" onCerrar={onCerrar}>
      <form className="m-form" id="rlForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mRolT">{titulo}</h2>
            {sub ? (
              <p className="m-sub" id="mRolSub">
                {sub}
              </p>
            ) : null}
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          {!movil ? (
            <div id="rlNameBox" className="sec">
              <div className="fr">
                <label htmlFor="rlName">Nombre del rol</label>
                <input
                  className="input"
                  id="rlName"
                  placeholder="Ej.: Supervisor, Solo lectura, Agendamiento"
                  autoComplete="off"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  aria-invalid={errNombre ? true : undefined}
                  aria-describedby={errNombre ? "rlNameMsg" : undefined}
                />
                <Msg id="rlNameMsg" texto={errNombre} />
              </div>
              <div className="fr">
                <label htmlFor="rlDesc">
                  Descripción <span className="opt">opcional</span>
                </label>
                <input
                  className="input"
                  id="rlDesc"
                  placeholder="Para qué es este rol"
                  autoComplete="off"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                />
              </div>
            </div>
          ) : null}
          <div className="rl-perms">
            <div className="rl-ph">
              <b>Qué puede hacer</b>
              <span className="num" id="rlCount">
                {marcados} de {total} permisos
              </span>
            </div>
            <div id="rlMods">
              {modulos.map((m) => {
                const ks = m.acciones.map((a) => `${m.clave}.${a.clave}`);
                const n = ks.filter((k) => sel.has(k)).length;
                return (
                  <section className="rl-mod" key={m.clave} aria-label={m.label}>
                    <div className="rl-mh">
                      <b>{m.label}</b>
                      <span className="num">
                        {n} de {ks.length}
                      </span>
                      {ks.length > 1 ? (
                        <button className="btn-out sm" type="button" data-rlall={m.clave} onClick={() => alternarModulo(m)}>
                          {n === ks.length ? "Quitar todo" : "Marcar todo"}
                        </button>
                      ) : null}
                    </div>
                    <div className="rl-opts">
                      {m.acciones.map((a) => {
                        const k = `${m.clave}.${a.clave}`;
                        return (
                          <label key={k} className={`mot-opt${!movil && a.clave === VER ? " ver" : ""}`}>
                            <input type="checkbox" data-rlp={k} checked={sel.has(k)} onChange={(e) => alternar(m, a.clave, e.target.checked)} />
                            {a.label}
                          </label>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="rlSubmit" disabled={guardando}>
            {movil ? "Guardar permisos" : rol ? "Guardar cambios" : "Crear rol"}
          </button>
        </footer>
      </form>
    </Capa>
  );
}
