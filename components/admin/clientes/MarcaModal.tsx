"use client";

// Nueva y Editar marca: panel-operacion.html › #mMarca (openMarca).

import { useState, type FormEvent } from "react";
import { guardarMarcaAction } from "@/app/actions/maestros";
import { Capa, Msg, normV } from "@/components/admin/usuarios/comun";
import { problemaDeBaja } from "@/lib/ui/estado-activo";
import type { Marca } from "@/lib/types";

export default function MarcaModal({
  clienteId,
  marca,
  marcas,
  onCerrar,
  onGuardado,
}: {
  clienteId: number;
  /** null = Nueva marca. */
  marca: Marca | null;
  /** Las del cliente: el nombre no se repite dentro del cliente. */
  marcas: Marca[];
  onCerrar: () => void;
  onGuardado: (texto: string) => void;
}) {
  const [nombre, setNombre] = useState(marca?.nombre ?? "");
  const [activa, setActiva] = useState(marca?.activo ?? true);
  const [why, setWhy] = useState(marca?.motivoInactivo ?? "");
  const [err, setErr] = useState({ nombre: "", why: "" });
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const n = nombre.trim();
    const dup = marcas.find((m) => m.id !== marca?.id && normV(m.nombre) === normV(n));
    const nuevos = {
      nombre: !n ? "Escribe el nombre de la marca." : dup ? "Ese cliente ya tiene una marca con ese nombre." : "",
      // El motivo de la baja lo exige la base (migración 039): la demo no lo tiene.
      why: problemaDeBaja(activa, why, "la marca") ?? "",
    };
    setErr(nuevos);
    if (nuevos.nombre || nuevos.why) return;
    setGuardando(true);
    const res = await guardarMarcaAction(marca?.id ?? null, { clienteId, nombre: n, activo: activa, motivoInactivo: activa ? null : why.trim() });
    setGuardando(false);
    if (!res.ok) {
      const msg = res.error ?? "No se pudo guardar.";
      setErr(/motivo|desactiva/i.test(msg) ? { nombre: "", why: msg } : { nombre: msg, why: "" });
      return;
    }
    onGuardado(marca ? `Marca ${n} guardada.` : `Marca ${n} creada.`);
  }

  return (
    <Capa id="mMarca" clase="modal sm" tituloId="mMarcaT" onCerrar={onCerrar}>
      <form className="m-form" id="mkForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <h2 id="mMarcaT">{marca ? "Editar marca" : "Nueva marca"}</h2>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <div className="fr">
            <label htmlFor="mkName">Nombre de la marca</label>
            <input
              className="input"
              id="mkName"
              autoComplete="off"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              aria-invalid={err.nombre ? true : undefined}
              aria-describedby={err.nombre ? "mkNameMsg" : undefined}
            />
            <Msg id="mkNameMsg" texto={err.nombre} />
          </div>
          <div className="seg2" role="radiogroup" aria-label="Estado de la marca">
            <label>
              <input type="radio" name="mkEst" value="activo" checked={activa} onChange={() => setActiva(true)} />
              <span>Activa</span>
            </label>
            <label>
              <input type="radio" name="mkEst" value="inactivo" checked={!activa} onChange={() => setActiva(false)} />
              <span>Inactiva</span>
            </label>
          </div>
          {activa ? null : (
            <div className="fr">
              <label htmlFor="mkWhy">Motivo</label>
              <input
                className="input"
                id="mkWhy"
                autoComplete="off"
                placeholder="Ej.: la marca cerró"
                value={why}
                onChange={(e) => setWhy(e.target.value)}
                aria-invalid={err.why ? true : undefined}
                aria-describedby={err.why ? "mkWhyMsg" : undefined}
              />
              <Msg id="mkWhyMsg" texto={err.why} />
            </div>
          )}
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="mkSubmit" disabled={guardando}>
            {marca ? "Guardar marca" : "Crear marca"}
          </button>
        </footer>
      </form>
    </Capa>
  );
}
