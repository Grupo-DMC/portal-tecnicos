"use client";

// Contacto de sucursal con cargos y alcance: panel-operacion.html › #mSCon
// (openSCon, drawRoles, scnTargets). Cada cargo vale para una sucursal, una
// marca, un cliente o una región.

import { useEffect, useRef, useState, type FormEvent } from "react";
import { agregarContactoSucursalAction } from "@/app/actions/sucursales";
import { Capa, Msg, correoValido, telFmt } from "@/components/admin/usuarios/comun";
import { plural } from "@/lib/ui/plural";
import { useReferencias } from "@/lib/ui/referencias";
import { REGIONES, regionDeLista } from "@/lib/ui/regiones";
import type { AlcanceTipo } from "@/lib/ui/contactos";
import type { Sucursal } from "@/lib/types";
import { ICS, corto } from "./comun";

const SCOPES: [AlcanceTipo, string][] = [
  ["SUCURSAL", "Sucursal"],
  ["MARCA", "Marca"],
  ["CLIENTE", "Cliente"],
  ["REGION", "Región"],
];
const TEL = "Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789).";

interface Rol {
  uid: number;
  cargo: string;
  scope: AlcanceTipo;
  target: string;
}
let siguiente = 1;

export default function ContactoSucursalModal({
  sucursal: s,
  onCerrar,
  onGuardado,
}: {
  sucursal: Sucursal;
  onCerrar: () => void;
  onGuardado: (texto: string) => void;
}) {
  const ref = useReferencias();
  const cliente = ref.clientes.find((c) => c.id === s.clienteId);
  const fant = cliente?.nombreFantasia ?? "";
  const objetivo = (scope: AlcanceTipo) =>
    scope === "SUCURSAL" ? String(s.id) : scope === "MARCA" ? String(s.marcaId) : scope === "CLIENTE" ? String(s.clienteId) : regionDeLista(s.region);

  /** scnTargets de la demo. */
  function opciones(scope: AlcanceTipo): [string, string][] {
    if (scope === "SUCURSAL")
      return ref.sucursales
        .filter((x) => x.clienteId === s.clienteId && (x.activo || x.id === s.id))
        .map((x): [string, string] => [String(x.id), corto(x.nombre, fant)])
        .sort((a, b) => a[1].localeCompare(b[1], "es"));
    if (scope === "MARCA") return ref.marcas.filter((m) => m.clienteId === s.clienteId).map((m) => [String(m.id), m.nombre]);
    if (scope === "CLIENTE") return [[String(s.clienteId), fant]];
    return REGIONES.map((r) => [r, r]);
  }

  const [nombre, setNombre] = useState("");
  const [mail, setMail] = useState("");
  const [tel, setTel] = useState("");
  const [roles, setRoles] = useState<Rol[]>(() => [{ uid: siguiente++, cargo: "", scope: "SUCURSAL", target: String(s.id) }]);
  const [err, setErr] = useState({ name: "", mail: "", tel: "", roles: "" });
  const [guardando, setGuardando] = useState(false);
  const enfocar = useRef<string | null>(null);

  useEffect(() => {
    if (!enfocar.current) return;
    document.getElementById(enfocar.current)?.focus();
    enfocar.current = null;
  });

  const cambiarRol = (uid: number, c: Partial<Rol>) => setRoles((rs) => rs.map((r) => (r.uid === uid ? { ...r, ...c } : r)));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const n = nombre.trim();
    const m = mail.trim();
    const t = tel.replace(/\s/g, "");
    const nuevos = {
      name: n.length < 3 ? "Escribe el nombre del contacto." : "",
      mail: m && !correoValido(m) ? "Ese correo no es válido." : "",
      tel: t && !/^\d{9}$/.test(t) ? TEL : "",
      roles: roles.some((r) => !r.cargo.trim()) ? "Escribe el cargo en cada fila." : "",
    };
    setErr(nuevos);
    if (Object.values(nuevos).some(Boolean)) return;
    setGuardando(true);
    const r = await agregarContactoSucursalAction({
      sucursalId: s.id,
      nombre: n,
      email: m,
      telefono: t,
      cargos: roles.map((x) => ({
        cargo: x.cargo.trim(),
        alcanceTipo: x.scope,
        alcanceId: x.scope === "REGION" ? null : Number(x.target),
        alcanceTexto: x.scope === "REGION" ? x.target : null,
      })),
    });
    setGuardando(false);
    if (!r.ok) {
      const k = r.campo === "nombre" ? "name" : r.campo === "email" ? "mail" : r.campo === "telefono" ? "tel" : "roles";
      setErr((x) => ({ ...x, [k]: r.error ?? "No se pudo guardar." }));
      return;
    }
    onGuardado(`Contacto ${n} creado con ${plural(roles.length, "cargo", "cargos")}.`);
  }

  return (
    <Capa id="mSCon" clase="modal" tituloId="mSConT" onCerrar={onCerrar}>
      <form className="m-form" id="scnForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <h2 id="mSConT">Nuevo contacto</h2>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <div className="fr">
            <label htmlFor="scnName">Nombre</label>
            <input
              className="input"
              id="scnName"
              autoComplete="off"
              aria-invalid={err.name ? true : undefined}
              value={nombre}
              onChange={(e) => {
                setNombre(e.target.value);
                setErr((x) => ({ ...x, name: "" }));
              }}
            />
            <Msg id="scnNameMsg" texto={err.name} />
          </div>
          <div className="g2">
            <div className="fr">
              <label htmlFor="scnMail">
                Correo <span className="opt">opcional</span>
              </label>
              <input
                className="input"
                id="scnMail"
                type="email"
                autoComplete="off"
                aria-invalid={err.mail ? true : undefined}
                value={mail}
                onChange={(e) => setMail(e.target.value)}
              />
              <Msg id="scnMailMsg" texto={err.mail} />
            </div>
            <div className="fr">
              <label htmlFor="scnTel">
                Teléfono <span className="opt">opcional</span>
              </label>
              <div className="phone">
                <span>+56</span>
                <input
                  className="input"
                  id="scnTel"
                  inputMode="numeric"
                  placeholder="9 1234 5678"
                  autoComplete="off"
                  aria-invalid={err.tel ? true : undefined}
                  value={tel}
                  onChange={(e) => setTel(e.target.value)}
                  onBlur={() => {
                    const d = tel.replace(/\D/g, "");
                    if (d.length === 9) setTel(telFmt(d));
                  }}
                />
              </div>
              <Msg id="scnTelMsg" texto={err.tel} />
            </div>
          </div>
          <fieldset className="fr scn-roles">
            <legend>Cargos y alcance</legend>
            <ol className="scn-list" id="scnRoles">
              {roles.map((r, i) => {
                const lbl = SCOPES.find(([k]) => k === r.scope)![1];
                return (
                  <li className="scn-role" key={r.uid}>
                    <div className="g2">
                      <div className="fr">
                        <label htmlFor={`scr-c${i}`}>Cargo</label>
                        <input
                          className="input"
                          id={`scr-c${i}`}
                          placeholder="Jefe de tienda, gerente de marca…"
                          autoComplete="off"
                          aria-invalid={err.roles && !r.cargo.trim() ? true : undefined}
                          value={r.cargo}
                          onChange={(e) => cambiarRol(r.uid, { cargo: e.target.value })}
                        />
                      </div>
                      <div className="fr">
                        <label htmlFor={`scr-s${i}`}>Vale para</label>
                        <select
                          className="input"
                          id={`scr-s${i}`}
                          value={r.scope}
                          onChange={(e) => {
                            const scope = e.target.value as AlcanceTipo;
                            cambiarRol(r.uid, { scope, target: objetivo(scope) });
                          }}
                        >
                          {SCOPES.map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="scn-row">
                      <div className="fr">
                        <label htmlFor={`scr-t${i}`}>{lbl}</label>
                        <select className="input" id={`scr-t${i}`} value={r.target} onChange={(e) => cambiarRol(r.uid, { target: e.target.value })}>
                          {opciones(r.scope).map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </div>
                      {roles.length > 1 ? (
                        <button className="link" type="button" onClick={() => setRoles((rs) => rs.filter((x) => x.uid !== r.uid))}>
                          Quitar cargo
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
            <button
              className="btn-out sm"
              type="button"
              id="scnAddRole"
              onClick={() => {
                enfocar.current = `scr-c${roles.length}`;
                setRoles((rs) => [...rs, { uid: siguiente++, cargo: "", scope: "MARCA", target: String(s.marcaId) }]);
              }}
            >
              {ICS.plus}Agregar otro cargo
            </button>
            <Msg id="scnRolesMsg" texto={err.roles} />
          </fieldset>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" disabled={guardando}>
            Crear contacto
          </button>
        </footer>
      </form>
    </Capa>
  );
}
