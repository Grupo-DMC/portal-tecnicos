"use client";

// «Agregar visita» del técnico (#tpAdd y tpOpenAdd de panel-operacion.html):
// cliente → sucursal, motivos (el picker de Nueva visita), fecha con el
// selector de la demo (parte en hoy, sin días pasados), hora y qué hay que hacer.

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Capa } from "@/components/admin/usuarios/comun";
import { SelectorMotivos, gruposDeMotivos } from "@/components/admin/NuevaVisitaHoja";
import DatePicker from "@/components/ui/DatePicker";
import Espera from "@/components/ui/Espera";
import { crearVisitaTecnicoAction } from "@/app/actions/visitas";
import { useReferencias } from "@/lib/ui/referencias";
import { useMotivosAlDia } from "@/lib/ui/motivos-al-dia";
import { isoADmy, dmyAIso } from "@/lib/ui/fecha";
import { sinCliente } from "@/components/admin/clientes/comun";
import { olvidarActividad } from "@/components/ui/DatePicker";
import { rutaVisita } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";

const FOCO = ".m-body select:not([disabled]), .m-body input:not([type=checkbox]):not([type=file]):not([type=hidden]), .m-body textarea, .m-body .dp-field";

function Msg({ id, texto }: { id: string; texto?: string }) {
  return (
    <p className="msg" id={id} hidden={!texto}>
      <span>{texto ?? ""}</span>
    </p>
  );
}

export default function HojaAgregar({ hoy, onCerrar }: { hoy: string; onCerrar: () => void }) {
  const ref = useReferencias();
  const router = useRouter();
  const { aviso } = useTp();
  const [cli, setCli] = useState("");
  const [suc, setSuc] = useState("");
  const [mot, setMot] = useState<string[]>([]);
  const [fecha, setFecha] = useState(hoy);
  const [hora, setHora] = useState("");
  const [que, setQue] = useState("");
  const [err, setErr] = useState<Partial<Record<"cli" | "suc" | "mot" | "fecha" | "hora", string>>>({});
  const [enviando, setEnviando] = useState(false);
  // El Checklist guardado, al día aunque lo hayan cambiado con la app abierta.
  const motivosAlDia = useMotivosAlDia();
  const grupos = useMemo(() => gruposDeMotivos(motivosAlDia), [motivosAlDia]);
  const clientes = useMemo(
    () =>
      ref.clientes
        .filter((c) => c.activo && ref.sucursales.some((s) => s.clienteId === c.id && s.activo))
        .sort((a, b) => a.nombreFantasia.localeCompare(b.nombreFantasia, "es")),
    [ref.clientes, ref.sucursales]
  );
  const sucursales = useMemo(
    () =>
      ref.sucursales
        .filter((s) => s.activo && String(s.clienteId) === cli)
        .map((s) => ({ id: s.id, nombre: sinCliente(s.nombre, clientes.find((c) => c.id === s.clienteId)?.nombreFantasia ?? "") }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    [ref.sucursales, cli, clientes]
  );

  function elegirCliente(v: string) {
    setCli(v);
    const ss = ref.sucursales.filter((s) => s.activo && String(s.clienteId) === v);
    setSuc(ss.length === 1 ? String(ss[0].id) : "");
    setErr((e) => ({ ...e, cli: undefined }));
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const nuevo: typeof err = {
      cli: cli ? undefined : "Elige el cliente.",
      suc: suc ? undefined : "Elige la sucursal.",
      mot: mot.length ? undefined : "Marca al menos un motivo.",
      fecha: !fecha ? "Elige la fecha." : fecha < hoy ? "No puede ser anterior a hoy." : undefined,
    };
    setErr(nuevo);
    const primero = (["cli", "suc", "mot", "fecha"] as const).find((k) => nuevo[k]);
    if (primero) {
      const sel = { cli: "#taCli", suc: "#taSuc", mot: "#taMot .mot-head", fecha: "#taFecha" }[primero];
      document.querySelector<HTMLElement>(sel)?.focus();
      return;
    }
    setEnviando(true);
    const r = await crearVisitaTecnicoAction({
      sucursalId: Number(suc),
      motivoCodigo: mot[0],
      motivosCodigos: mot,
      fecha,
      hora: hora || null,
      trabajo: que.trim(),
    }).catch(() => ({ ok: false, error: "No se pudo guardar en el servidor. Revisa la conexión e inténtalo otra vez." }) as const);
    setEnviando(false);
    if (!r.ok || !("folio" in r) || !r.folio) {
      const texto = r.error ?? "No se pudo agregar la visita.";
      if (/hora/i.test(texto)) setErr((x) => ({ ...x, hora: texto }));
      else aviso(texto);
      return;
    }
    olvidarActividad();
    onCerrar();
    aviso(`Agregaste ${r.folio}. Coordinación ya la ve en su panel.`);
    router.push(rutaVisita(r.folio));
    router.refresh();
  }

  return (
    <Capa id="tpAdd" clase="sheet tp-sheet" ambito="" tituloId="tpAddT" onCerrar={onCerrar} foco={FOCO}>
      <form className="m-form" id="tpAddF" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="tpAddT">Agregar visita</h2>
            <p className="m-sub">Queda a tu nombre y coordinación la ve en su panel.</p>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <div className="fr">
            <label htmlFor="taCli">Cliente</label>
            <select className="input" id="taCli" value={cli} aria-invalid={err.cli ? true : undefined} onChange={(e) => elegirCliente(e.target.value)}>
              <option value="">Elige el cliente</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombreFantasia}
                </option>
              ))}
            </select>
            <Msg id="taCliMsg" texto={err.cli} />
          </div>
          <div className="fr">
            <label htmlFor="taSuc">Sucursal</label>
            <select
              className="input"
              id="taSuc"
              value={suc}
              disabled={!cli || !sucursales.length}
              aria-invalid={err.suc ? true : undefined}
              onChange={(e) => {
                setSuc(e.target.value);
                setErr((x) => ({ ...x, suc: undefined }));
              }}
            >
              {!cli ? (
                <option value="">Primero elige el cliente</option>
              ) : !sucursales.length ? (
                <option value="">Este cliente no tiene sucursales</option>
              ) : (
                <>
                  {sucursales.length > 1 ? <option value="">Elige la sucursal</option> : null}
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </>
              )}
            </select>
            <Msg id="taSucMsg" texto={err.suc} />
          </div>
          <div className="fr">
            <span className="tp-lbl" id="taMotL">
              Motivo de la visita
            </span>
            <SelectorMotivos
              id="taMot"
              rotuloId="taMotL"
              grupos={grupos}
              marcados={mot}
              onAviso={aviso}
              onCambio={(c) => {
                setMot(c);
                setErr((x) => ({ ...x, mot: undefined, hora: undefined }));
              }}
            />
            <Msg id="taMotMsg" texto={err.mot} />
          </div>
          <div className="g2">
            <div className="fr">
              <label id="taFechaL">Fecha</label>
              <DatePicker
                modo="single"
                variante="demo"
                id="taFecha"
                rotuloId="taFechaL"
                minDate={hoy}
                maxDate={null}
                valor={fecha ? isoADmy(fecha) : ""}
                invalido={Boolean(err.fecha)}
                onChange={(v) => {
                  setFecha(v ? dmyAIso(v) : "");
                  setErr((x) => ({ ...x, fecha: undefined }));
                }}
              />
              <Msg id="taFechaMsg" texto={err.fecha} />
            </div>
            <div className="fr">
              <label htmlFor="taHora">
                Hora <small>opcional</small>
              </label>
              <input
                className="input"
                type="time"
                id="taHora"
                value={hora}
                aria-invalid={err.hora ? true : undefined}
                onChange={(e) => {
                  setHora(e.target.value);
                  setErr((x) => ({ ...x, hora: undefined }));
                }}
              />
              <Msg id="taHoraMsg" texto={err.hora} />
            </div>
          </div>
          <div className="fr">
            <label htmlFor="taQue">
              Qué hay que hacer <small>opcional</small>
            </label>
            <textarea
              className="input ta"
              id="taQue"
              rows={3}
              placeholder="Ej: La tienda pidió revisar la antena de la salida"
              value={que}
              onChange={(e) => setQue(e.target.value)}
            />
          </div>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" disabled={enviando}>
            <Espera activo={enviando}>Agregar visita</Espera>
          </button>
        </footer>
      </form>
    </Capa>
  );
}
