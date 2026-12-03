"use client";

// Agregar contacto del cliente: panel-operacion.html › #mCon (openCon).

import { useState, type FormEvent } from "react";
import { agregarContactoClienteAction } from "@/app/actions/clientes";
import { Capa, Msg, correoValido } from "@/components/admin/usuarios/comun";
import SelectBuscable from "@/components/ui/SelectBuscable";
import type { Marca } from "@/lib/types";

type Campo = "nombre" | "email" | "telefono";

export default function ContactoModal({
  clienteId,
  fant,
  marcas,
  onCerrar,
  onGuardado,
}: {
  clienteId: number;
  fant: string;
  marcas: Marca[];
  onCerrar: () => void;
  onGuardado: (texto: string) => void;
}) {
  const [v, setV] = useState({ nombre: "", cargo: "", email: "", tel: "", marca: "", actas: false });
  const [err, setErr] = useState<Record<Campo, string>>({ nombre: "", email: "", telefono: "" });
  const [guardando, setGuardando] = useState(false);
  const poner = (k: "nombre" | "cargo" | "email" | "tel" | "marca") => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const n = v.nombre.trim();
    const mail = v.email.trim();
    const tel = v.tel.replace(/\s/g, "");
    const nuevos: Record<Campo, string> = {
      nombre: n.length < 3 ? "Escribe el nombre del contacto." : "",
      email: !mail ? "Escribe el correo: es por donde le llegan las actas." : !correoValido(mail) ? "Ese correo no es válido." : "",
      telefono: tel && !/^\d{9}$/.test(tel) ? "Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789)." : "",
    };
    setErr(nuevos);
    if (nuevos.nombre || nuevos.email || nuevos.telefono) return;
    setGuardando(true);
    const res = await agregarContactoClienteAction({
      clienteId,
      marcaId: v.marca ? Number(v.marca) : null,
      nombre: n,
      cargo: v.cargo.trim(),
      email: mail,
      telefono: tel,
      recibeActas: v.actas,
    });
    setGuardando(false);
    if (!res.ok) {
      setErr((x) => ({ ...x, [res.campo ?? "nombre"]: res.error ?? "No se pudo guardar." }));
      return;
    }
    onGuardado(`Contacto ${n} agregado.`);
  }

  const props = (k: Campo, id: string) => ({
    className: "input",
    id,
    autoComplete: "off",
    "aria-invalid": err[k] ? true : undefined,
    "aria-describedby": err[k] ? `${id}Msg` : undefined,
  });

  return (
    <Capa id="mCon" clase="modal sm" tituloId="mConT" onCerrar={onCerrar}>
      <form className="m-form" id="ctForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <h2 id="mConT">Agregar contacto</h2>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <div className="g2">
            <div className="fr">
              <label htmlFor="ctName">Nombre</label>
              <input {...props("nombre", "ctName")} value={v.nombre} onChange={poner("nombre")} />
              <Msg id="ctNameMsg" texto={err.nombre} />
            </div>
            <div className="fr">
              <label htmlFor="ctCargo">Cargo</label>
              <input className="input" id="ctCargo" placeholder="Ej.: Jefe de prevención" autoComplete="off" value={v.cargo} onChange={poner("cargo")} />
            </div>
            <div className="fr">
              <label htmlFor="ctMail">Correo</label>
              <input {...props("email", "ctMail")} type="email" value={v.email} onChange={poner("email")} />
              <Msg id="ctMailMsg" texto={err.email} />
            </div>
            <div className="fr">
              <label htmlFor="ctTel">Teléfono</label>
              <div className="phone">
                <span>+56</span>
                <input {...props("telefono", "ctTel")} inputMode="numeric" placeholder="9 1234 5678" value={v.tel} onChange={poner("tel")} />
              </div>
              <Msg id="ctTelMsg" texto={err.telefono} />
            </div>
          </div>
          <div className="fr">
            <label htmlFor="ctMarca">De la marca</label>
            <SelectBuscable
              id="ctMarca"
              valor={v.marca}
              onChange={(marca) => poner("marca")({ target: { value: marca } })}
              opciones={[
                { v: "", t: `De la empresa (${fant})` },
                ...marcas.filter((m) => m.nombre !== fant).map((m) => ({ v: String(m.id), t: m.nombre })),
              ]}
            />
          </div>
          <label className="check-row">
            <input type="checkbox" id="ctActas" checked={v.actas} onChange={(e) => setV((x) => ({ ...x, actas: e.target.checked }))} /> Recibe las actas por correo
          </label>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" disabled={guardando}>
            Guardar contacto
          </button>
        </footer>
      </form>
    </Capa>
  );
}
