"use client";

// Reagendar / No se pudo realizar / Cancelar (#tpAct y tpOpenAct de
// panel-operacion.html). Las tres avisan a coordinación (tecnico.estado).

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Capa } from "@/components/admin/usuarios/comun";
import DatePicker, { olvidarActividad } from "@/components/ui/DatePicker";
import Espera from "@/components/ui/Espera";
import { cambiarEstadoVisitaAction } from "@/app/actions/visitas";
import { dmyAIso, isoADmy } from "@/lib/ui/fecha";
import type { TpVisita } from "@/lib/contratos/tecnico";
import { Ic, tpDayName, tpTitle } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";

export type AccionTp = "re" | "no" | "cancel";

const TP_NO = ["La tienda estaba cerrada", "No me dejaron entrar", "No estaba quien debía recibir", "Faltó material o repuesto", "Otro motivo"];
const TP_RE = ["La tienda pidió otro día", "No alcancé a llegar", "Faltó material o repuesto", "Otro motivo"];
const FOCO = ".m-body select, .m-body input:not([type=checkbox]):not([type=file]):not([type=hidden]), .m-body textarea, .m-body .dp-field";

function Msg({ id, texto }: { id: string; texto?: string }) {
  return (
    <p className="msg" id={id} hidden={!texto}>
      <span>{texto ?? ""}</span>
    </p>
  );
}

export default function HojaAccion({ kind, v, hoy, onCerrar }: { kind: AccionTp; v: TpVisita; hoy: string; onCerrar: () => void }) {
  const router = useRouter();
  const { aviso } = useTp();
  const opciones = kind === "re" ? TP_RE : TP_NO;
  const [why, setWhy] = useState(opciones[0]);
  const [nota, setNota] = useState("");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [err, setErr] = useState<{ fecha?: string; nota?: string }>({});
  const [enviando, setEnviando] = useState(false);

  const T = {
    re: ["Reagendar visita", `${v.folio}, ${tpTitle(v)}. Coordinación ve el cambio y el motivo.`, "Reagendar"],
    no: ["No se pudo realizar", "La visita queda pendiente y coordinación decide si se reagenda. Cuenta qué pasó.", "Avisar a coordinación"],
    cancel: ["Cancelar la visita", "Úsalo solo si la visita ya no hace falta. Si es otro día, mejor reagéndala.", "Cancelar visita"],
  }[kind];

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const n = nota.trim();
    const errNota = kind === "cancel" && !n ? "Escribe por qué se cancela." : kind !== "cancel" && why === "Otro motivo" && !n ? "Cuenta brevemente qué pasó." : undefined;
    let errFecha: string | undefined;
    if (kind === "re") {
      errFecha = !fecha
        ? "Elige la nueva fecha."
        : fecha < hoy
          ? "La fecha no puede ser anterior a hoy."
          : fecha === v.fecha && hora === (v.hora ?? "")
            ? "Es la misma fecha y hora de ahora."
            : undefined;
    }
    setErr({ fecha: errFecha, nota: errNota });
    if (errFecha) return document.querySelector<HTMLElement>("#trFecha")?.focus();
    if (errNota) return document.querySelector<HTMLElement>("#trNota")?.focus();

    setEnviando(true);
    const motivo = kind === "cancel" ? n : `${why}${n ? `: ${n}` : ""}`;
    const r = await cambiarEstadoVisitaAction({
      folio: v.folio,
      estado: kind === "re" ? "REAGENDADA" : kind === "no" ? "PENDIENTE" : "CANCELADA",
      motivo,
      fechaNueva: kind === "re" ? fecha : null,
      horaNueva: kind === "re" ? hora || null : null,
    }).catch(() => ({ ok: false, error: "No se pudo guardar en el servidor. Revisa la conexión e inténtalo otra vez." }));
    setEnviando(false);
    if (!r.ok) return aviso(r.error ?? "No se pudo guardar.");
    olvidarActividad();
    onCerrar();
    if (kind === "re") aviso(`Reagendaste ${v.folio} para el ${tpDayName(fecha)}.`);
    else if (kind === "no") aviso("Avisaste a coordinación que no se pudo realizar.");
    else {
      aviso(`Cancelaste ${v.folio}.`);
      router.push("/tecnico/visitas");
    }
    router.refresh();
  }

  const radios = (
    <fieldset className="tp-opts" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="tp-lbl" style={{ marginBottom: 6 }}>
        Motivo
      </legend>
      {opciones.map((m) => (
        <label className="tp-opt" key={m}>
          <input type="radio" name="trWhy" value={m} checked={why === m} onChange={() => setWhy(m)} />
          {m}
        </label>
      ))}
    </fieldset>
  );

  return (
    <Capa id="tpAct" clase="sheet tp-sheet" ambito="" tituloId="tpActT" onCerrar={onCerrar} foco={FOCO}>
      <form className="m-form" id="tpActF" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="tpActT">{T[0]}</h2>
            <p className="m-sub" id="tpActS">
              {T[1]}
            </p>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body" id="tpActB">
          {kind === "re" ? (
            <>
              <div className="g2">
                <div className="fr">
                  <label id="trFechaL">Nueva fecha</label>
                  <DatePicker
                    modo="single"
                    variante="demo"
                    id="trFecha"
                    rotuloId="trFechaL"
                    minDate={hoy}
                    maxDate={null}
                    valor={fecha ? isoADmy(fecha) : ""}
                    invalido={Boolean(err.fecha)}
                    aria-describedby="trFechaMsg"
                    onChange={(x) => {
                      setFecha(x ? dmyAIso(x) : "");
                      setErr((e) => ({ ...e, fecha: undefined }));
                    }}
                  />
                  <Msg id="trFechaMsg" texto={err.fecha} />
                </div>
                <div className="fr">
                  <label htmlFor="trHora">
                    Hora <small>opcional</small>
                  </label>
                  <input className="input" type="time" id="trHora" value={hora} onChange={(e) => setHora(e.target.value)} />
                </div>
              </div>
              {radios}
              <div className="fr">
                <label htmlFor="trNota">
                  Detalle <small>obligatorio si eliges «Otro motivo»</small>
                </label>
                <textarea className="input ta" id="trNota" rows={2} value={nota} aria-invalid={err.nota ? true : undefined} onChange={(e) => setNota(e.target.value)} />
                <Msg id="trNotaMsg" texto={err.nota} />
              </div>
            </>
          ) : kind === "no" ? (
            <>
              {radios}
              <div className="fr">
                <label htmlFor="trNota">
                  Qué pasó <small>obligatorio si eliges «Otro motivo»</small>
                </label>
                <textarea
                  className="input ta"
                  id="trNota"
                  rows={3}
                  placeholder="Ej: Llegué a las 12:10 y la cortina estaba abajo"
                  value={nota}
                  aria-invalid={err.nota ? true : undefined}
                  onChange={(e) => setNota(e.target.value)}
                />
                <Msg id="trNotaMsg" texto={err.nota} />
              </div>
            </>
          ) : (
            <>
              <p className="tp-alert">
                <Ic n="warn" />
                <span>
                  <b>La visita deja de estar en tu lista.</b>
                  {v.estado === "en_curso" ? "La hora de inicio queda registrada en el historial." : "Coordinación ve quién la canceló y por qué."}
                </span>
              </p>
              <div className="fr">
                <label htmlFor="trNota">Por qué se cancela</label>
                <textarea className="input ta" id="trNota" rows={3} value={nota} aria-invalid={err.nota ? true : undefined} onChange={(e) => setNota(e.target.value)} />
                <Msg id="trNotaMsg" texto={err.nota} />
              </div>
            </>
          )}
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Volver
          </button>
          <button className={kind === "cancel" ? "btn-danger" : "btn-pri"} type="submit" id="tpActGo" disabled={enviando}>
            <Espera activo={enviando}>{T[2]}</Espera>
          </button>
        </footer>
      </form>
    </Capa>
  );
}
