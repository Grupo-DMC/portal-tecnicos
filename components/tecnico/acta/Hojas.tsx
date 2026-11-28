"use client";

// Los paneles del formulario del acta (panel-operacion.html): #tfTrab (trabajo
// realizado de un motivo), #tfProb (un problema detectado) y #tfSign (firma).

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Capa } from "@/components/admin/usuarios/comun";
import type { TfChecklist, TfFirma, TfGrupo, TfMotivo, TfProblema, TfSel } from "@/lib/contratos/tecnico";
import { Ic, ahoraHM } from "@/components/tecnico/comun";
import { motivoCk, opcionesDe, plural, rutFormat, rutValido, selCount, tipoDe, trabajoDe } from "@/components/tecnico/acta/modelo";

const FOCO = ".m-body input:not([type=hidden]):not([type=file]), .m-body select, .m-body textarea, .m-body button";

function Cerrar({ onCerrar }: { onCerrar: () => void }) {
  return (
    <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
      ✕
    </button>
  );
}

/** La tarjeta de opciones de un trabajo o tipo de problema (tfOptsCard): casilla o − N +. */
export function OpcionesCard({ name, g, sel, onSel }: { name: string; g: TfGrupo[]; sel: TfSel; onSel: (sel: TfSel) => void }) {
  if (!g.length) return null;
  return (
    <div className="tf-tcard">
      <b>{name}</b>
      {g.map((grupo, gi) => (
        <div key={gi} style={{ display: "contents" }}>
          {grupo.name ? <span className="tf-gl">{grupo.name}</span> : null}
          {grupo.items.map((it) => {
            const n = sel[it.id] || 0;
            return it.q ? (
              <div key={it.id} className={`tf-opt${n ? " on" : ""}`}>
                <span>{it.n}</span>
                <span className="tf-qty" role="group" aria-label={`Cantidad de ${it.n}`}>
                  <button type="button" disabled={!n} aria-label="Menos" onClick={() => onSel({ ...sel, [it.id]: Math.max(0, n - 1) })}>
                    −
                  </button>
                  <output aria-live="polite">{n}</output>
                  <button type="button" aria-label="Más" onClick={() => onSel({ ...sel, [it.id]: n + 1 })}>
                    +
                  </button>
                </span>
              </div>
            ) : (
              <div key={it.id} className={`tf-opt${n ? " on" : ""}`}>
                <label>
                  <input type="checkbox" checked={n > 0} onChange={(e) => onSel({ ...sel, [it.id]: e.target.checked ? 1 : 0 })} />
                  {it.n}
                </label>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ---------- #tfTrab ---------- */

export function HojaTrabajos({
  motivo,
  ck,
  onGuardar,
  onCerrar,
}: {
  motivo: TfMotivo;
  ck: TfChecklist;
  onGuardar: (tr: TfMotivo["tr"]) => void;
  onCerrar: () => void;
}) {
  const ids = motivoCk(ck, motivo.codigo)?.tr ?? [];
  const [sel, setSel] = useState<Record<string, TfSel>>(() => Object.fromEntries(motivo.tr.map((t) => [t.codigo, { ...t.sel }])));
  const [error, setError] = useState("");
  const errRef = useRef<HTMLParagraphElement>(null);
  const chosen = ids.filter((id) => sel[id]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    const marcados = Object.keys(sel);
    if (!marcados.length) return setError("Marca al menos un trabajo.");
    const vacios = marcados.map((c) => trabajoDe(ck, c)).filter((t) => t && t.g.length && !selCount(sel[t.codigo]));
    if (vacios.length) {
      setError(`Detalla ${vacios.map((t) => `«${t!.name}»`).join(", ")}: marca o cuenta al menos una opción.`);
      requestAnimationFrame(() => errRef.current?.scrollIntoView({ block: "center" }));
      return;
    }
    const orden = ids.length ? ids : marcados;
    onGuardar(orden.filter((c) => sel[c]).map((codigo) => ({ codigo, sel: sel[codigo] })));
  }

  return (
    <Capa id="tfTrab" clase="sheet tp-sheet tf-sheet" ambito="" tituloId="tfTrabT" onCerrar={onCerrar} foco={FOCO}>
      <form className="m-form" id="tfTrabF" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="tfTrabT">Trabajo realizado · {motivo.name}</h2>
          </div>
          <Cerrar onCerrar={onCerrar} />
        </header>
        <div className="m-body" id="tfTrabB">
          {!ids.length ? (
            <div className="tp-empty">
              <b>Este motivo no tiene trabajos en el Checklist.</b>Pide a coordinación que los agregue; mientras, anótalo en «Detalle del trabajo».
            </div>
          ) : (
            <>
              <p className="tf-step">
                <i>1</i>¿Qué trabajo hiciste?
              </p>
              <div className="tf-checks">
                {ids.map((id) => {
                  const t = trabajoDe(ck, id);
                  if (!t) return null;
                  return (
                    <label className="tf-ck" key={id}>
                      <input
                        type="checkbox"
                        data-tft={id}
                        checked={Boolean(sel[id])}
                        onChange={(e) => {
                          setError("");
                          setSel((s) => {
                            const n = { ...s };
                            if (e.target.checked) n[id] = n[id] ?? {};
                            else delete n[id];
                            return n;
                          });
                        }}
                      />
                      <span>
                        {t.name}
                        {t.g.length ? <small>{plural(opcionesDe(t.g), "opción", "opciones")} para detallar</small> : null}
                      </span>
                    </label>
                  );
                })}
              </div>
              {chosen.some((id) => trabajoDe(ck, id)?.g.length) ? (
                <>
                  <p className="tf-step">
                    <i>2</i>Detalla lo que hiciste
                  </p>
                  {chosen.map((id) => {
                    const t = trabajoDe(ck, id)!;
                    return <OpcionesCard key={id} name={t.name} g={t.g} sel={sel[id]} onSel={(x) => (setError(""), setSel((s) => ({ ...s, [id]: x })))} />;
                  })}
                </>
              ) : null}
            </>
          )}
          <p className="tf-err" id="tfTrabErr" ref={errRef} hidden={!error} role={error ? "alert" : undefined}>
            {error}
          </p>
        </div>
        <footer className="m-foot">
          <button className="tf-go" type="submit" id="tfTrabGo">
            {chosen.length ? `${motivo.tr.length ? "Guardar" : "Agregar"} ${plural(chosen.length, "trabajo", "trabajos")}` : "Agregar a la visita"}
          </button>
        </footer>
      </form>
    </Capa>
  );
}

/* ---------- #tfProb ---------- */

export function HojaProblema({
  inicial,
  ck,
  onGuardar,
  onCerrar,
}: {
  inicial: TfProblema | null;
  ck: TfChecklist;
  onGuardar: (p: TfProblema) => void;
  onCerrar: () => void;
}) {
  const tipoIni = inicial ? tipoDe(ck, inicial.tipo) : null;
  const [cat, setCat] = useState(tipoIni?.cat ?? ck.categorias[0] ?? "");
  const [tipo, setTipo] = useState<string | null>(inicial?.tipo ?? null);
  const [sel, setSel] = useState<TfSel>(inicial ? { ...inicial.sel } : {});
  const [que, setQue] = useState(inicial?.que ?? "");
  const [error, setError] = useState("");
  const errRef = useRef<HTMLParagraphElement>(null);
  const tipos = ck.tipos.filter((t) => t.cat === cat);
  const t = tipo ? tipoDe(ck, tipo) : undefined;

  function enviar(e: FormEvent) {
    e.preventDefault();
    const msg = !t
      ? "Elige el tipo de problema."
      : t.g.length && !selCount(sel) && !que.trim()
        ? "Marca qué equipo o pieza tiene el problema, o escribe qué encontraste."
        : !t.g.length && que.trim().length < 5
          ? "Cuenta con tus palabras qué encontraste."
          : "";
    if (msg) {
      setError(msg);
      requestAnimationFrame(() => errRef.current?.scrollIntoView({ block: "center" }));
      return;
    }
    onGuardar({ id: inicial?.id ?? null, tipo: tipo!, sel, que: que.trim() });
  }

  return (
    <Capa id="tfProb" clase="sheet tp-sheet tf-sheet" ambito="" tituloId="tfProbT" onCerrar={onCerrar} foco={FOCO}>
      <form className="m-form" id="tfProbF" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="tfProbT">Problema detectado</h2>
            <p className="m-sub">Un problema por ficha. Coordinación lo sigue en Problemas hasta que quede resuelto.</p>
          </div>
          <Cerrar onCerrar={onCerrar} />
        </header>
        <div className="m-body" id="tfProbB">
          <span className="tp-lbl">Categoría</span>
          <div className="tf-chips" role="group" aria-label="Categoría">
            {ck.categorias.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === cat}
                onClick={() => {
                  setCat(c);
                  setTipo(null);
                  setSel({});
                  setError("");
                }}
              >
                {c}
              </button>
            ))}
          </div>
          <span className="tp-lbl">Tipo de problema</span>
          <div className="tf-chips" role="group" aria-label="Tipo de problema">
            {tipos.length ? (
              tipos.map((x) => (
                <button
                  key={x.codigo}
                  type="button"
                  aria-pressed={x.codigo === tipo}
                  onClick={() => {
                    if (tipo !== x.codigo) setSel({});
                    setTipo(x.codigo);
                    setError("");
                  }}
                >
                  {x.name}
                </button>
              ))
            ) : (
              <span className="tp-note">Esta categoría no tiene tipos.</span>
            )}
          </div>
          {t ? (
            <>
              <OpcionesCard name={t.name} g={t.g} sel={sel} onSel={(x) => (setError(""), setSel(x))} />
              <div className="fr">
                <label htmlFor="tfPQue">
                  {t.g.length ? (
                    <>
                      Qué encontraste <small>opcional</small>
                    </>
                  ) : (
                    "¿Qué encontraste?"
                  )}
                </label>
                <textarea
                  className="input"
                  id="tfPQue"
                  rows={3}
                  placeholder="Ej: La antena 2 suena sola cuando pasa el carro"
                  value={que}
                  onChange={(e) => setQue(e.target.value)}
                />
              </div>
            </>
          ) : (
            <p className="tp-note">Elige el tipo para ver qué detallar.</p>
          )}
          <p className="tf-err" id="tfProbErr" ref={errRef} hidden={!error} role={error ? "alert" : undefined}>
            {error}
          </p>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" data-close onClick={onCerrar}>
            Cancelar
          </button>
          <button className="tf-go" type="submit" id="tfProbGo" style={{ width: "auto" }}>
            {inicial ? "Guardar problema" : "Agregar problema"}
          </button>
        </footer>
      </form>
    </Capa>
  );
}

/* ---------- #tfSign ---------- */

interface Pad {
  fit: () => void;
  clear: () => void;
  empty: () => boolean;
  data: () => string;
  draw: (src: string) => void;
}

/** El recuadro de firma (tfPadOn): trazo con el dedo o el mouse, en alta densidad. */
function usePad(ref: React.RefObject<HTMLCanvasElement | null>): Pad {
  const pts = useRef(0);
  const fit = useCallback(() => {
    const cv = ref.current;
    if (!cv) return;
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!r.width) return;
    cv.width = r.width * dpr;
    cv.height = r.height * dpr;
    const ctx = cv.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#231A29";
  }, [ref]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    let on = false;
    const pos = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      cv.setPointerCapture?.(e.pointerId);
      on = true;
      const [x, y] = pos(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
    };
    const move = (e: PointerEvent) => {
      if (!on) return;
      const [x, y] = pos(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      pts.current++;
    };
    const up = () => {
      on = false;
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    return () => {
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
    };
  }, [ref]);
  return {
    fit,
    clear: () => {
      const cv = ref.current;
      if (!cv) return;
      cv.getContext("2d")!.clearRect(0, 0, cv.width, cv.height);
      pts.current = 0;
    },
    empty: () => pts.current < 12,
    data: () => ref.current!.toDataURL("image/png"),
    draw: (src: string) => {
      const cv = ref.current;
      if (!cv) return;
      const r = cv.getBoundingClientRect(), ctx = cv.getContext("2d")!, im = new Image();
      im.onload = () => {
        ctx.clearRect(0, 0, cv.width, cv.height);
        const k = Math.min(r.width / im.width, r.height / im.height);
        const w = im.width * k, h = im.height * k;
        ctx.drawImage(im, (r.width - w) / 2, (r.height - h) / 2, w, h);
      };
      im.src = src;
      pts.current = 99;
    },
  };
}

export function HojaFirma({
  nombre,
  rut,
  pendientes,
  onGuardar,
  onCerrar,
}: {
  nombre: string;
  rut: string;
  /** Secciones obligatorias que faltan (sin la firma). */
  pendientes: string[];
  onGuardar: (f: TfFirma) => void;
  onCerrar: () => void;
}) {
  const [nom, setNom] = useState(nombre);
  const [r, setR] = useState(rut);
  const [err, setErr] = useState<{ nom?: string; rut?: string; pad?: string }>({});
  const [ancho, setAncho] = useState(false);
  const cvS = useRef<HTMLCanvasElement>(null);
  const cvW = useRef<HTMLCanvasElement>(null);
  const padS = usePad(cvS);
  const padW = usePad(cvW);
  const anchoBtn = useRef<HTMLButtonElement>(null);
  const okW = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      padS.fit();
      padS.clear();
    });
    return () => cancelAnimationFrame(id);
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!ancho) return;
    const id = requestAnimationFrame(() => {
      padW.fit();
      padW.clear();
      okW.current?.focus();
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ancho]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = nom.trim(), rr = r.trim();
    const nuevo = {
      nom: n.length < 3 ? "Escribe el nombre de quien firma." : undefined,
      rut: !rr ? "Escribe el RUT." : !rutValido(rr) ? "El RUT no es válido." : undefined,
      pad: padS.empty() ? "Falta la firma: que firme dentro del recuadro o a lo ancho." : undefined,
    };
    setErr(nuevo);
    if (nuevo.nom) return document.getElementById("sgNom")?.focus();
    if (nuevo.rut) return document.getElementById("sgRut")?.focus();
    if (nuevo.pad) return cvS.current?.focus();
    onGuardar({ nombre: n, rut: rutFormat(rr), img: padS.data(), hora: ahoraHM() });
  }

  return (
    <Capa id="tfSign" clase="sheet tp-sheet tf-sheet" ambito="" tituloId="tfSignT" onCerrar={onCerrar} foco="#sgNom">
      <form className="m-form" id="tfSignF" noValidate onSubmit={enviar}>
        <header className="m-head">
          <div>
            <h2 id="tfSignT">Firma de la tienda</h2>
            <p className="m-sub">Quien recibe firma con el dedo. Revisen juntos el acta antes de confirmar.</p>
          </div>
          <Cerrar onCerrar={onCerrar} />
        </header>
        <div className="m-body">
          <div className="tf-row2">
            <div className="fr">
              <label htmlFor="sgNom">Nombre</label>
              <input className="input" id="sgNom" placeholder="Quien firma" autoComplete="off" value={nom} aria-invalid={err.nom ? true : undefined} onChange={(e) => setNom(e.target.value)} />
              <p className="msg" id="sgNomMsg" hidden={!err.nom}>
                <span>{err.nom}</span>
              </p>
            </div>
            <div className="fr">
              <label htmlFor="sgRut">RUT</label>
              <input
                className="input"
                id="sgRut"
                placeholder="11.111.111-1"
                inputMode="text"
                autoComplete="off"
                value={r}
                aria-invalid={err.rut ? true : undefined}
                onChange={(e) => setR(e.target.value)}
                onBlur={() => rutValido(r) && setR(rutFormat(r))}
              />
              <p className="msg" id="sgRutMsg" hidden={!err.rut}>
                <span>{err.rut}</span>
              </p>
            </div>
          </div>
          <button
            ref={anchoBtn}
            className="tp-btn"
            type="button"
            id="sgWideBtn"
            style={{ background: "var(--ink)", color: "#fff", borderColor: "var(--ink)", justifyContent: "space-between" }}
            onClick={() => setAncho(true)}
          >
            Firmar a lo ancho (más espacio)
            <Ic n="wide" />
          </button>
          <div className="fr">
            <span className="tp-lbl" id="sgPadL">
              O firma dentro del recuadro
            </span>
            <div className="tf-pad">
              <button className="btn-out sm clr" type="button" id="sgClr" onClick={() => padS.clear()}>
                Borrar
              </button>
              <canvas id="sgPad" ref={cvS} aria-labelledby="sgPadL" role="img" tabIndex={-1} />
            </div>
            <p className="msg" id="sgPadMsg" hidden={!err.pad}>
              <span>{err.pad}</span>
            </p>
          </div>
          <div id="sgWarn">
            {pendientes.length ? (
              <p className="tf-warn">
                <i aria-hidden="true" />
                <span>
                  {pendientes.join(", ")} {pendientes.length === 1 ? "quedó pendiente" : "quedaron pendientes"}. Puedes firmar igual, pero el acta no se cierra hasta completarlo.
                </span>
              </p>
            ) : null}
          </div>
          <div className="tf-wide" id="sgWide" hidden={!ancho}>
            <header>
              <p>Firma de lado a lado. Gira el celular si te acomoda.</p>
              <div>
                <button className="btn-out sm" type="button" id="sgWClr" onClick={() => padW.clear()}>
                  Borrar
                </button>
                <button
                  ref={okW}
                  className="btn-pri sm"
                  type="button"
                  id="sgWOk"
                  onClick={() => {
                    const ok = !padW.empty(), src = ok ? padW.data() : "";
                    setAncho(false);
                    if (ok) padS.draw(src);
                    anchoBtn.current?.focus();
                  }}
                >
                  Listo
                </button>
              </div>
            </header>
            <div className="tf-pad">
              <canvas id="sgWPad" ref={cvW} role="img" aria-label="Recuadro grande para firmar" />
            </div>
          </div>
        </div>
        <footer className="m-foot">
          <button className="tf-go" type="submit">
            Confirmar firma
            <Ic n="check" />
          </button>
        </footer>
      </form>
    </Capa>
  );
}
