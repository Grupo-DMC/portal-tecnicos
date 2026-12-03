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
import SelectConAlta from "@/components/ui/SelectConAlta";
import { crearVisitaTecnicoAction } from "@/app/actions/visitas";
import { puede, useReferencias } from "@/lib/ui/referencias";
import { useMotivosAlDia } from "@/lib/ui/motivos-al-dia";
import { isoADmy, dmyAIso } from "@/lib/ui/fecha";
import { sinCliente } from "@/components/admin/clientes/comun";
import { olvidarActividad } from "@/components/ui/DatePicker";
import { rutaVisita } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";

// Al abrir, el foco va a la ✕: si fuera al primer campo (Cliente, que ahora es un selector
// buscable) se abriría su lista sola, y en el celular saldría el teclado antes de tocar nada.
const FOCO = "[data-close]";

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
        // Un cliente recién creado desde esta lista todavía no tiene sucursales: se mantiene mientras esté elegido.
        .filter((c) => (c.activo && ref.sucursales.some((s) => s.clienteId === c.id && s.activo)) || String(c.id) === cli)
        .sort((a, b) => a.nombreFantasia.localeCompare(b.nombreFantasia, "es")),
    [ref.clientes, ref.sucursales, cli]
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
            <SelectConAlta
              id="taCli"
              valor={cli}
              opciones={clientes.map((c) => ({ v: String(c.id), t: c.nombreFantasia }))}
              onChange={elegirCliente}
              placeholder="Elige el cliente"
              invalido={Boolean(err.cli)}
              ariaDescribedby={err.cli ? "taCliMsg" : undefined}
             
              alta="cliente"
            />
            <Msg id="taCliMsg" texto={err.cli} />
          </div>
          <div className="fr">
            <label htmlFor="taSuc">Sucursal</label>
            <SelectConAlta
              id="taSuc"
              valor={suc}
              opciones={sucursales.map((x) => ({ v: String(x.id), t: x.nombre }))}
              onChange={(v) => {
                setSuc(v);
                setErr((x) => ({ ...x, suc: undefined }));
              }}
              placeholder={
                !cli ? "Primero elige el cliente" : !sucursales.length ? "Este cliente no tiene sucursales" : "Elige la sucursal"
              }
              // Sin sucursales el campo sigue activo si se puede crear una: es la forma de agregar la primera.
              disabled={!cli || (!sucursales.length && !puede(ref, "sucursales.crear"))}
              invalido={Boolean(err.suc)}
              ariaDescribedby={err.suc ? "taSucMsg" : undefined}
             
              alta="sucursal"
              clienteId={cli}
            />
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
