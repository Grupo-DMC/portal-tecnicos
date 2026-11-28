"use client";

// «Nuevo usuario» / «Editar usuario»: #mUsr de panel-operacion.html.

import { useMemo, useState, type FormEvent } from "react";
import { guardarUsuarioAction } from "@/app/actions/maestros";
import { generarClave } from "@/lib/ui/clave";
import { rolDelPanel, tieneRolTecnico } from "@/lib/roles";
import type { Rol, RolUsuario, Tecnico, Usuario } from "@/lib/types";
import { Capa, IC, Msg, correoValido, nombreCorto } from "./comun";

/** El valor del select «Acceso al panel»: "" sin panel, "ADMIN" o "R:<id>" (un rol del panel). */
const SIN_PANEL = "";
const ADMIN = "ADMIN";
const PREFIJO = "R:";

export const DESC_ADMIN = "Acceso total al panel. No se edita: así nadie queda afuera.";
const DESC_CELULAR = "Entra solo por el celular y ve sus visitas. Necesita un técnico vinculado.";
const PROPIA = "Es tu propia cuenta: no puedes quitarte el rol ni desactivarte.";

function valorAcceso(u: Usuario, roles: Rol[]): string {
  const panel = rolDelPanel(u.roles);
  if (panel === "ADMIN") return ADMIN;
  if (panel === "COORDINADOR") return u.rolId ? `${PREFIJO}${u.rolId}` : `${PREFIJO}${roles.find((r) => r.esSistema)?.id ?? ""}`;
  return SIN_PANEL;
}

export interface PrecargaCuenta {
  email: string;
  tecnicoId: number;
}

export default function CuentaHoja({
  cuenta,
  precarga,
  usuarios,
  tecnicos,
  roles,
  yoId,
  onCerrar,
  onHecho,
  onAviso,
}: {
  /** null = cuenta nueva. */
  cuenta: Usuario | null;
  /** «Crearle una cuenta» desde la tarjeta de un técnico. */
  precarga?: PrecargaCuenta | null;
  usuarios: Usuario[];
  tecnicos: Tecnico[];
  roles: Rol[];
  yoId: number;
  onCerrar: () => void;
  onHecho: (texto: string) => void;
  onAviso: (texto: string) => void;
}) {
  const propia = cuenta?.id === yoId;
  const porDefecto = `${PREFIJO}${(roles.find((r) => r.esSistema) ?? roles[0])?.id ?? ""}`;
  const [mail, setMail] = useState(cuenta?.email ?? precarga?.email ?? "");
  const [acceso, setAcceso] = useState(cuenta ? valorAcceso(cuenta, roles) : precarga ? SIN_PANEL : roles.length ? porDefecto : ADMIN);
  const [tecOn, setTecOn] = useState(cuenta ? tieneRolTecnico(cuenta.roles) : Boolean(precarga));
  const [tecId, setTecId] = useState(String(cuenta?.tecnicoId ?? precarga?.tecnicoId ?? ""));
  const [pass, setPass] = useState("");
  const [verPass, setVerPass] = useState(false);
  const [activa, setActiva] = useState(cuenta ? cuenta.activo : true);
  const [motivo, setMotivo] = useState(cuenta?.motivoInactivo ?? "");
  const [err, setErr] = useState<Record<"mail" | "tec" | "pass" | "why", string>>({ mail: "", tec: "", pass: "", why: "" });
  const [guardando, setGuardando] = useState(false);

  const celular = acceso === SIN_PANEL;
  const conTecnico = celular || tecOn;
  const rolElegido = acceso.startsWith(PREFIJO) ? roles.find((r) => `${PREFIJO}${r.id}` === acceso) : undefined;
  const hint = propia ? PROPIA : celular ? DESC_CELULAR : acceso === ADMIN ? DESC_ADMIN : rolElegido?.descripcion ?? "";

  // Un técnico va con una sola cuenta: los que ya tienen otra se ven, pero no se eligen.
  const usados = useMemo(
    () => new Set(usuarios.filter((u) => u.id !== cuenta?.id && u.tecnicoId && tieneRolTecnico(u.roles)).map((u) => u.tecnicoId)),
    [usuarios, cuenta]
  );

  function generar() {
    setPass(generarClave());
    setVerPass(true);
    setErr((e) => ({ ...e, pass: "" }));
    onAviso("Contraseña generada. Cópiala antes de guardar: después no se puede ver.");
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const correo = mail.trim().toLowerCase();
    const tec = conTecnico ? tecId : "";
    const why = motivo.trim();
    const nuevo = {
      mail: !correoValido(correo)
        ? "Escribe un correo válido."
        : usuarios.some((u) => u.id !== cuenta?.id && u.email.toLowerCase() === correo)
          ? "Ya hay una cuenta con ese correo."
          : "",
      tec: conTecnico && !tec ? "Elige qué técnico es." : "",
      pass:
        !cuenta && pass.length < 10
          ? "Escribe una contraseña de al menos 10 caracteres o genera una."
          : cuenta && pass && pass.length < 10
            ? "Si la cambias, que tenga al menos 10 caracteres."
            : pass && correo.split("@")[0] && pass.toLowerCase().includes(correo.split("@")[0])
              ? "Que no contenga el correo."
              : "",
      why: !activa && why.length < 3 ? "Anota por qué se desactiva, para que otros lo sepan." : "",
    };
    setErr(nuevo);
    if (Object.values(nuevo).some(Boolean)) {
      // Como en la demo: el foco al primer campo con error.
      const primero = (["mail", "tec", "pass", "why"] as const).find((k) => nuevo[k]);
      document.getElementById({ mail: "uaMail", tec: "uaTecSel", pass: "uaPass", why: "uaWhy" }[primero!])?.focus();
      return;
    }

    const roles_: RolUsuario[] = celular
      ? ["TECNICO"]
      : [acceso === ADMIN ? "ADMIN" : "COORDINADOR", ...(tecOn ? (["TECNICO"] as RolUsuario[]) : [])];
    setGuardando(true);
    const res = await guardarUsuarioAction(cuenta?.id ?? null, {
      email: correo,
      roles: roles_,
      rolId: rolElegido?.id ?? null,
      tecnicoId: tec ? Number(tec) : null,
      activo: activa,
      motivoInactivo: activa ? null : why,
      password: pass,
    });
    setGuardando(false);
    if (!res.ok) {
      const error = res.error ?? "No se pudo guardar.";
      // El error del servidor va bajo su campo cuando se sabe cuál es.
      if (/correo/i.test(error)) setErr((x) => ({ ...x, mail: error }));
      else if (/contraseña/i.test(error)) setErr((x) => ({ ...x, pass: error }));
      else if (/técnico/i.test(error) && conTecnico) setErr((x) => ({ ...x, tec: error }));
      else if (/motivo/i.test(error)) setErr((x) => ({ ...x, why: error }));
      else onAviso(error);
      return;
    }
    onHecho(
      cuenta
        ? `Cuenta ${correo} actualizada.${pass ? " Deberá cambiar la contraseña al entrar." : ""}`
        : `Cuenta ${correo} creada. Deberá cambiar la contraseña al entrar.`
    );
  }

  return (
    <Capa id="mUsr" clase="sheet" tituloId="mUsrT" onCerrar={onCerrar}>
      <form className="m-form" id="uaForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mUsrT">{cuenta ? "Editar usuario" : "Nuevo usuario"}</h2>
            <p className="m-sub">Las contraseñas se guardan cifradas: no se pueden consultar, solo reemplazar.</p>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <section className="sec">
            <h3>Cuenta</h3>
            <div className="fr">
              <label htmlFor="uaMail">Correo</label>
              <input
                className="input"
                id="uaMail"
                type="email"
                autoComplete="off"
                placeholder="nombre@grupodmc.cl"
                value={mail}
                onChange={(e) => setMail(e.target.value)}
                aria-invalid={err.mail ? true : undefined}
                aria-describedby={err.mail ? "uaMailMsg" : undefined}
              />
              <Msg id="uaMailMsg" texto={err.mail} />
            </div>
          </section>
          <section className="sec">
            <h3>Acceso</h3>
            <div className="fr">
              <div className="lbl-row">
                <label htmlFor="uaRole">Acceso al panel</label>
                <label className="mini-check">
                  <input
                    type="checkbox"
                    id="uaTec"
                    checked={conTecnico}
                    disabled={celular}
                    onChange={(e) => setTecOn(e.target.checked)}
                  />{" "}
                  También es técnico
                </label>
              </div>
              <select className="input" id="uaRole" value={acceso} disabled={propia}
                onChange={(e) => {
                  setAcceso(e.target.value);
                  // Sin panel la cuenta es de técnico: la casilla queda marcada aunque después se elija un rol.
                  if (e.target.value === SIN_PANEL) setTecOn(true);
                }}
              >
                <option value={SIN_PANEL}>Sin panel: solo técnico (celular)</option>
                <option value={ADMIN}>Administrador</option>
                {roles.map((r) => (
                  <option key={r.id} value={`${PREFIJO}${r.id}`}>
                    {r.nombre}
                  </option>
                ))}
              </select>
              <p className="hint" id="uaRoleHint">
                {hint}
              </p>
            </div>
            <div className="fr" id="uaTecBox" hidden={!conTecnico}>
              <label htmlFor="uaTecSel">Técnico vinculado</label>
              <select
                className="input"
                id="uaTecSel"
                value={tecId}
                onChange={(e) => setTecId(e.target.value)}
                aria-invalid={err.tec ? true : undefined}
                aria-describedby={err.tec ? "uaTecMsg" : undefined}
              >
                <option value="">Elige el técnico…</option>
                {tecnicos.map((t) => (
                  <option key={t.id} value={t.id} disabled={usados.has(t.id)}>
                    {nombreCorto(t)}
                    {usados.has(t.id) ? " (ya tiene cuenta)" : !t.activo ? " (inactivo)" : ""}
                  </option>
                ))}
              </select>
              <Msg id="uaTecMsg" texto={err.tec} />
            </div>
          </section>
          <section className="sec">
            <h3>Contraseña</h3>
            <div className="fr">
              <div className="ua-pw">
                <input
                  className="input"
                  id="uaPass"
                  type={verPass ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Mínimo 10 caracteres"
                  aria-label="Contraseña"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  aria-invalid={err.pass ? true : undefined}
                  aria-describedby={err.pass ? "uaPassHint uaPassMsg" : "uaPassHint"}
                />
                <button
                  className="icon-btn sm"
                  type="button"
                  id="uaEye"
                  aria-label={verPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={verPass}
                  onClick={() => setVerPass((v) => !v)}
                >
                  {IC.ojo}
                </button>
                <button className="btn-out sm" type="button" id="uaGen" onClick={generar}>
                  Generar
                </button>
              </div>
              <p className="hint" id="uaPassHint">
                {cuenta
                  ? "Déjala vacía para no cambiarla. Si pones una, la persona tendrá que cambiarla al entrar."
                  : "La persona tendrá que cambiarla la primera vez que entre."}
              </p>
              <Msg id="uaPassMsg" texto={err.pass} />
            </div>
          </section>
          <section className="sec">
            <h3>Estado</h3>
            <div className="seg2" role="radiogroup" aria-label="Estado de la cuenta">
              <label>
                <input type="radio" name="uaEst" value="activo" checked={activa} disabled={propia} onChange={() => setActiva(true)} />
                <span>Activa</span>
              </label>
              <label>
                <input type="radio" name="uaEst" value="inactivo" checked={!activa} disabled={propia} onChange={() => setActiva(false)} />
                <span>Inactiva</span>
              </label>
            </div>
            <div className="fr" id="uaWhyBox" hidden={activa}>
              <label htmlFor="uaWhy">Motivo</label>
              <input
                className="input"
                id="uaWhy"
                placeholder="Ej.: renunció, cuenta de prueba…"
                autoComplete="off"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                aria-invalid={err.why ? true : undefined}
                aria-describedby={err.why ? "uaWhyMsg" : undefined}
              />
              <Msg id="uaWhyMsg" texto={err.why} />
            </div>
          </section>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="uaSubmit" disabled={guardando}>
            {cuenta ? "Guardar cambios" : "Crear usuario"}
          </button>
        </footer>
      </form>
    </Capa>
  );
}
