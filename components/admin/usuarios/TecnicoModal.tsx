"use client";

// «Nuevo técnico» / «Editar técnico»: #mTec de panel-operacion.html.

import { useState, type FormEvent } from "react";
import { guardarTecnicoAction } from "@/app/actions/maestros";
import { fmtRut, rutCompleto, rutDvCorrecto, rutLimpio } from "@/lib/ui/formato";
import type { Tecnico } from "@/lib/types";
import { Capa, Msg, correoValido, telefonoEnCampo, telFmt } from "./comun";

type Campo = "nom" | "rut" | "ap1" | "mail" | "tel" | "why";
const IDS: Record<Campo, string> = { nom: "tcNom", rut: "tcRut", ap1: "tcAp1", mail: "tcMail", tel: "tcTel", why: "tcWhy" };
const rutValido = (v: string) => rutCompleto(v) && rutDvCorrecto(v);

export default function TecnicoModal({
  tecnico,
  tecnicos,
  onCerrar,
  onHecho,
  onAviso,
}: {
  tecnico: Tecnico | null;
  tecnicos: Tecnico[];
  onCerrar: () => void;
  onHecho: (texto: string) => void;
  onAviso: (texto: string) => void;
}) {
  const [v, setV] = useState({
    nom: tecnico?.nombres ?? "",
    ap1: tecnico?.apellidoPaterno ?? "",
    ap2: tecnico?.apellidoMaterno ?? "",
    rut: tecnico?.rut ?? "",
    mail: tecnico?.email ?? "",
    tel: telefonoEnCampo(tecnico?.telefono),
    activo: tecnico ? tecnico.activo : true,
    why: tecnico?.motivoInactivo ?? "",
  });
  const [err, setErr] = useState<Record<Campo, string>>({ nom: "", rut: "", ap1: "", mail: "", tel: "", why: "" });
  const [guardando, setGuardando] = useState(false);
  const poner = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const d = {
      nom: v.nom.trim(),
      ap1: v.ap1.trim(),
      ap2: v.ap2.trim(),
      rut: v.rut.trim(),
      mail: v.mail.trim().toLowerCase(),
      tel: v.tel.replace(/\D/g, ""),
      why: v.why.trim(),
    };
    const nuevo: Record<Campo, string> = {
      nom: d.nom.length < 2 ? "Escribe los nombres." : "",
      ap1: d.ap1.length < 2 ? "Escribe el apellido paterno." : "",
      rut: !rutValido(d.rut)
        ? "El RUT no es válido. Revisa el dígito verificador."
        : tecnicos.some((t) => t.id !== tecnico?.id && rutLimpio(t.rut) === rutLimpio(d.rut))
          ? "Ya hay un técnico con ese RUT."
          : "",
      mail: !correoValido(d.mail)
        ? "Escribe un correo válido."
        : tecnicos.some((t) => t.id !== tecnico?.id && t.email.toLowerCase() === d.mail)
          ? "Ya hay un técnico con ese correo."
          : "",
      // Solo celulares: el 9 y los 8 dígitos que siguen.
      tel: !/^9\d{8}$/.test(d.tel) ? "Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678)." : "",
      why: !v.activo && d.why.length < 3 ? "Anota por qué se desactiva." : "",
    };
    setErr(nuevo);
    const primero = (Object.keys(IDS) as Campo[]).find((k) => nuevo[k]);
    if (primero) {
      document.getElementById(IDS[primero])?.focus();
      return;
    }
    setGuardando(true);
    const res = await guardarTecnicoAction(tecnico?.id ?? null, {
      nombres: d.nom,
      apellidoPaterno: d.ap1,
      apellidoMaterno: d.ap2 || null,
      rut: fmtRut(d.rut),
      email: d.mail,
      telefono: `+56 ${telFmt(d.tel)}`,
      activo: v.activo,
      motivoInactivo: v.activo ? null : d.why,
    });
    setGuardando(false);
    if (!res.ok) {
      const error = res.error ?? "No se pudo guardar.";
      if (/RUT/.test(error)) setErr((x) => ({ ...x, rut: error }));
      else if (/correo/i.test(error)) setErr((x) => ({ ...x, mail: error }));
      else if (/teléfono/i.test(error)) setErr((x) => ({ ...x, tel: error }));
      else onAviso(error);
      return;
    }
    const nombre = `${d.nom} ${d.ap1}`;
    onHecho(tecnico ? `${nombre} actualizado.` : `Técnico ${nombre} creado. Créale una cuenta para que pueda entrar.`);
  }

  const campo = (k: Campo, etiqueta: React.ReactNode, input: React.ReactNode) => (
    <div className="fr">
      <label htmlFor={IDS[k]}>{etiqueta}</label>
      {input}
      <Msg id={`${IDS[k]}Msg`} texto={err[k]} />
    </div>
  );
  const props = (k: Campo) => ({
    className: "input",
    id: IDS[k],
    autoComplete: "off",
    "aria-invalid": err[k] ? true : undefined,
    "aria-describedby": err[k] ? `${IDS[k]}Msg` : undefined,
  });

  return (
    <Capa id="mTec" clase="modal" tituloId="mTecT" onCerrar={onCerrar}>
      <form className="m-form" id="tcForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mTecT">{tecnico ? "Editar técnico" : "Nuevo técnico"}</h2>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <div className="g2">
            {campo("nom", "Nombres", <input {...props("nom")} value={v.nom} onChange={poner("nom")} />)}
            {campo(
              "rut",
              "RUT",
              <input
                {...props("rut")}
                placeholder="11.111.111-1"
                value={v.rut}
                onChange={poner("rut")}
                onBlur={() => rutValido(v.rut) && setV((x) => ({ ...x, rut: fmtRut(x.rut) }))}
              />
            )}
            {campo("ap1", "Apellido paterno", <input {...props("ap1")} value={v.ap1} onChange={poner("ap1")} />)}
            <div className="fr">
              <label htmlFor="tcAp2">
                Apellido materno <span className="opt">opcional</span>
              </label>
              <input className="input" id="tcAp2" autoComplete="off" value={v.ap2} onChange={poner("ap2")} />
            </div>
            {campo("mail", "Correo", <input {...props("mail")} type="email" value={v.mail} onChange={poner("mail")} />)}
            {campo(
              "tel",
              "Teléfono",
              <div className="phone">
                <span>+56</span>
                <input {...props("tel")} inputMode="numeric" placeholder="9 1234 5678" value={v.tel} onChange={poner("tel")} />
              </div>
            )}
          </div>
          <div className="seg2" role="radiogroup" aria-label="Estado del técnico">
            <label>
              <input type="radio" name="tcEst" value="activo" checked={v.activo} onChange={() => setV((x) => ({ ...x, activo: true }))} />
              <span>Activo</span>
            </label>
            <label>
              <input type="radio" name="tcEst" value="inactivo" checked={!v.activo} onChange={() => setV((x) => ({ ...x, activo: false }))} />
              <span>Inactivo</span>
            </label>
          </div>
          <div className="fr" id="tcWhyBox" hidden={v.activo}>
            <label htmlFor="tcWhy">Motivo</label>
            <input {...props("why")} placeholder="Ej.: terminó su contrato" value={v.why} onChange={poner("why")} />
            <Msg id="tcWhyMsg" texto={err.why} />
          </div>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="tcSubmit" disabled={guardando}>
            {tecnico ? "Guardar cambios" : "Crear técnico"}
          </button>
        </footer>
      </form>
    </Capa>
  );
}
