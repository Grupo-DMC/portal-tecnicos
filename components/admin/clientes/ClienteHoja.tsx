"use client";

// Nuevo y Editar cliente: panel-operacion.html › #mCli (openCliForm).

import { useState, type FormEvent } from "react";
import { guardarClienteAction } from "@/app/actions/maestros";
import { Capa, Msg } from "@/components/admin/usuarios/comun";
import SelectBuscable from "@/components/ui/SelectBuscable";
import { fmtRut, rutCompleto, rutDvCorrecto, rutLimpio } from "@/lib/ui/formato";
import { problemaDeBaja } from "@/lib/ui/estado-activo";
import type { Cliente } from "@/lib/types";

type Campo = "razon" | "rut" | "fant" | "gar" | "why";
const SIN_ERR: Record<Campo, string> = { razon: "", rut: "", fant: "", gar: "", why: "" };
const IDS: Record<Campo, string> = { razon: "cfRazon", rut: "cfRut", fant: "cfFant", gar: "cfGar", why: "cfWhy" };

/** El RUT de la demo (rutValid): cuerpo completo y dígito verificador correcto. */
const rutValido = (v: string) => rutCompleto(v) && rutDvCorrecto(v);

export interface ClienteRut {
  id: number;
  rut: string;
  nombreFantasia: string;
}

export default function ClienteHoja({
  cliente,
  otros,
  onCerrar,
  onGuardado,
}: {
  /** null = Nuevo cliente. */
  cliente: Cliente | null;
  /** Todos los clientes, para avisar el RUT repetido sin ir al servidor. */
  otros: ClienteRut[];
  onCerrar: () => void;
  onGuardado: (texto: string, id: number) => void;
}) {
  const [v, setV] = useState({
    razon: cliente?.razonSocial ?? "",
    rut: cliente?.rut ?? "",
    fant: cliente?.nombreFantasia ?? "",
    plan: cliente?.planCalibracion === true ? "si" : cliente?.planCalibracion === false ? "no" : "",
    gar: cliente?.garantiaMeses ? String(cliente.garantiaMeses) : "",
    activo: cliente?.activo ?? true,
    why: cliente?.motivoInactivo ?? "",
    notas: cliente?.notas ?? "",
  });
  const [err, setErr] = useState(SIN_ERR);
  const [guardando, setGuardando] = useState(false);
  const poner = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const razon = v.razon.trim();
    const rut = v.rut.trim();
    const fant = v.fant.trim();
    const gar = v.gar.trim();
    const rutCambio = !cliente || rutLimpio(rut) !== rutLimpio(cliente.rut);
    const dup = otros.find((c) => c.id !== cliente?.id && rutLimpio(c.rut) === rutLimpio(rut));
    const nuevos: Record<Campo, string> = {
      razon: razon.length < 3 ? "Escribe la razón social." : "",
      rut: !rut
        ? "Escribe el RUT de la empresa."
        : rutCambio && !rutValido(rut)
          ? "El RUT no es válido. Revisa el dígito verificador."
          : dup
            ? `Ese RUT ya es de ${dup.nombreFantasia}.`
            : "",
      fant: !fant ? "Escribe el nombre con que lo conocen." : "",
      gar: gar && (!/^\d{1,3}$/.test(gar) || Number(gar) > 240) ? "Usa solo números de meses, por ejemplo 12." : "",
      // El motivo de la baja lo exige la base (migración 039): la demo no lo tiene.
      why: problemaDeBaja(v.activo, v.why, "el cliente") ?? "",
    };
    setErr(nuevos);
    const primero = (Object.keys(nuevos) as Campo[]).find((k) => nuevos[k]);
    if (primero) {
      document.getElementById(IDS[primero])?.scrollIntoView({ block: "center" });
      return;
    }
    setGuardando(true);
    const res = await guardarClienteAction(cliente?.id ?? null, {
      razonSocial: razon,
      rut: rutValido(rut) ? fmtRut(rut) : rut,
      nombreFantasia: fant,
      planCalibracion: v.plan === "si" ? true : v.plan === "no" ? false : null,
      garantiaMeses: gar && Number(gar) > 0 ? Number(gar) : null,
      activo: v.activo,
      motivoInactivo: v.activo ? null : v.why.trim(),
      notas: v.notas.trim() || null,
    });
    setGuardando(false);
    if (!res.ok || !res.id) {
      const msg = res.error ?? "No se pudo guardar.";
      if (/RUT/i.test(msg)) setErr((x) => ({ ...x, rut: msg }));
      else if (/motivo|desactiva/i.test(msg)) setErr((x) => ({ ...x, why: msg }));
      else setErr((x) => ({ ...x, razon: msg }));
      return;
    }
    onGuardado(cliente ? `${fant} actualizado.` : `Cliente ${fant} creado. Agrégale sus sucursales en Sucursales.`, res.id);
  }

  const props = (k: Campo) => ({
    className: "input",
    id: IDS[k],
    autoComplete: "off",
    "aria-invalid": err[k] ? true : undefined,
    "aria-describedby": err[k] ? `${IDS[k]}Msg` : undefined,
  });

  return (
    <Capa id="mCli" clase="sheet" tituloId="mCliT" onCerrar={onCerrar}>
      <form className="m-form" id="clForm" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="mCliT">{cliente ? "Editar cliente" : "Nuevo cliente"}</h2>
          </div>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <section className="sec">
            <h3>Empresa</h3>
            <div className="fr">
              <label htmlFor="cfRazon">Razón social</label>
              <input {...props("razon")} value={v.razon} onChange={poner("razon")} />
              <Msg id="cfRazonMsg" texto={err.razon} />
            </div>
            <div className="g2">
              <div className="fr">
                <label htmlFor="cfRut">RUT</label>
                <input
                  {...props("rut")}
                  placeholder="76.123.456-7"
                  value={v.rut}
                  onChange={poner("rut")}
                  onBlur={(e) => rutValido(e.target.value) && setV((x) => ({ ...x, rut: fmtRut(e.target.value) }))}
                />
                <Msg id="cfRutMsg" texto={err.rut} />
              </div>
              <div className="fr">
                <label htmlFor="cfFant">Nombre fantasía</label>
                <input {...props("fant")} value={v.fant} onChange={poner("fant")} />
                <Msg id="cfFantMsg" texto={err.fant} />
              </div>
            </div>
          </section>
          <section className="sec">
            <h3>Planes</h3>
            <div className="g2">
              <div className="fr">
                <label htmlFor="cfPlan">
                  En plan de calibración <span className="opt">opcional</span>
                </label>
                <SelectBuscable
                  id="cfPlan"
                  valor={v.plan}
                  onChange={(plan) => poner("plan")({ target: { value: plan } })}
                  opciones={[
                    { v: "", t: "Sin indicar" },
                    { v: "si", t: "Sí" },
                    { v: "no", t: "No" },
                  ]}
                  buscar={false}
                />
              </div>
              <div className="fr">
                <label htmlFor="cfGar">
                  Garantía, en meses <span className="opt">opcional</span>
                </label>
                <input {...props("gar")} inputMode="numeric" placeholder="12" value={v.gar} onChange={poner("gar")} />
                <Msg id="cfGarMsg" texto={err.gar} />
              </div>
            </div>
          </section>
          <section className="sec">
            <h3>Estado y notas</h3>
            <div className="seg2" role="radiogroup" aria-label="Estado del cliente">
              <label>
                <input type="radio" name="cfEst" value="activo" checked={v.activo} onChange={() => setV((x) => ({ ...x, activo: true }))} />
                <span>Activo</span>
              </label>
              <label>
                <input type="radio" name="cfEst" value="inactivo" checked={!v.activo} onChange={() => setV((x) => ({ ...x, activo: false }))} />
                <span>Inactivo</span>
              </label>
            </div>
            {v.activo ? null : (
              <div className="fr">
                <label htmlFor="cfWhy">Motivo</label>
                <input {...props("why")} placeholder="Ej.: dejó de ser cliente" value={v.why} onChange={poner("why")} />
                <Msg id="cfWhyMsg" texto={err.why} />
              </div>
            )}
            <div className="fr">
              <label htmlFor="cfNotas">Notas</label>
              <textarea
                className="input ta"
                id="cfNotas"
                rows={3}
                placeholder="Lo que conviene saber de este cliente"
                value={v.notas}
                onChange={poner("notas")}
              />
            </div>
          </section>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" id="cfSubmit" disabled={guardando}>
            {cliente ? "Guardar cambios" : "Crear cliente"}
          </button>
        </footer>
      </form>
    </Capa>
  );
}
