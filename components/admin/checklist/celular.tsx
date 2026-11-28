"use client";

import { Fragment, useState, type ReactNode } from "react";
import { CK_REQ, ckMotOf, reqOn, type CK, type CkGrupo, type CkItem, type TabK } from "./modelo";

// «Así lo ve el técnico»: el celular de la demo (ckPreview, ckPhone, ckPOpt, ckPGroups). Muestra
// en vivo lo que se está editando; las casillas, los − + y las opciones se pueden tocar.

function Caja({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="ck-po">
      <label>
        <button className="bx" type="button" aria-pressed={on} aria-label={label} onClick={() => setOn(!on)} />
        {label}
      </label>
    </div>
  );
}

function Cantidad({ label }: { label: string }) {
  const [v, setV] = useState(0);
  return (
    <div className="ck-po">
      <span>{label}</span>
      <span className="ck-stp">
        <button type="button" aria-label={`Menos ${label}`} onClick={() => setV(Math.max(0, v - 1))}>
          −
        </button>
        <output>{v}</output>
        <button type="button" aria-label={`Más ${label}`} onClick={() => setV(v + 1)}>
          +
        </button>
      </span>
    </div>
  );
}

const POpt = ({ it }: { it: Pick<CkItem, "n" | "q"> }) => (it.q ? <Cantidad label={it.n} /> : <Caja label={it.n} />);

function PGroups({ g }: { g: CkGrupo[] }) {
  return (
    <>
      {g.map((x) => (
        <PGrupo key={x.id} g={x} />
      ))}
    </>
  );
}
function PGrupo({ g }: { g: CkGrupo }) {
  return (
    <>
      {g.name ? <span className="gl">{g.name}</span> : null}
      {g.items.map((it) => (
        <POpt key={it.id} it={it} />
      ))}
    </>
  );
}
const conOpciones = (g: CkGrupo[]) => g.some((x) => x.name || x.items.length);

function Phone({ top, title, children }: { top: string; title: ReactNode; children: ReactNode }) {
  return (
    <div className="ck-phone">
      <div className="ck-scr">
        <div className="ck-pbar">
          <span>9:41</span>
          <i />
          <span>DMC</span>
        </div>
        <div className="ck-ptop">
          <small>{top}</small>
          <h4>{title}</h4>
        </div>
        <div className="ck-pbody">{children}</div>
      </div>
    </div>
  );
}

function Cargos({ ck }: { ck: CK }) {
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div className="ck-pc">
      <span className="gl">Nombre</span>
      <div className="ck-pta" style={{ minHeight: 0 }}>
        Silena Basoalto
      </div>
      <span className="gl">Cargo (opcional)</span>
      {ck.car.map((e) => (
        <div className="ck-po" key={e.id}>
          <label>
            <button className="bx" type="button" aria-pressed={sel === e.id} aria-label={e.name} onClick={() => setSel(e.id)} />
            {e.name}
          </label>
        </div>
      ))}
    </div>
  );
}

/** El contenido de `.ck-side`: la etiqueta, qué se muestra y el celular (o la maqueta del panel). */
export function Celular({ ck, tab, prev, open, show }: { ck: CK; tab: TabK; prev: string | null; open: Set<string>; show: boolean }) {
  const k = tab;
  let cap = "";
  let html: ReactNode = null;
  if (k === "req") {
    const req = CK_REQ.filter(([, , key]) => reqOn(ck, key)).length;
    cap = "El acta en el celular";
    html = (
      <Phone top="Acta V-2026-01090" title="Antes de cerrar">
        {CK_REQ.map(([n, , key], i) => {
          const on = reqOn(ck, key);
          return (
            <div key={n} className={`ck-pstep ${on ? "req" : ""}`}>
              <i>{i + 1}</i>
              <span>{n}</span>
              <em>{on ? "Obligatoria" : "Opcional"}</em>
            </div>
          );
        })}
        <div className="ck-pbtn">Cerrar visita</div>
        <p className="ck-pempty">{req} de 6 secciones hay que llenarlas para cerrar.</p>
      </Phone>
    );
  } else if (k === "mot" || k === "trab") {
    const m = k === "mot" ? (ck.mot.find((x) => x.id === prev) ?? ck.mot.find((x) => open.has(x.id)) ?? ck.mot[0]) : null;
    const t = k === "trab" ? (ck.trab.find((x) => x.id === prev) ?? ck.trab.find((x) => open.has(x.id)) ?? ck.trab[0]) : null;
    if (k === "mot" && !m) {
      cap = "Sin motivos";
      html = (
        <Phone top="Motivo y trabajo realizado" title="Sin motivos">
          <p className="ck-pempty">Crea un motivo para verlo aquí.</p>
        </Phone>
      );
    } else if (m) {
      const trs = m.tr.map((id) => ck.trab.find((x) => x.id === id)).filter((x) => x !== undefined);
      cap = `Motivo «${m.name || "Sin nombre"}»`;
      html = (
        <Phone top="Motivo y trabajo realizado" title={<span className="ck-pchip">{m.name || "Sin nombre"}</span>}>
          {trs.length ? (
            trs.map((x) => (
              <div className="ck-pc" key={x.id}>
                <h5>{x.name || "Trabajo sin nombre"}</h5>
                {conOpciones(x.g) ? <PGroups g={x.g} /> : <span className="ck-pempty">Sin subtrabajos: solo se marca como hecho.</span>}
              </div>
            ))
          ) : (
            <p className="ck-pempty">Este motivo todavía no tiene trabajos.</p>
          )}
        </Phone>
      );
    } else if (t) {
      const ms = ckMotOf(ck, t.id);
      cap = `Trabajo «${t.name || "Sin nombre"}»`;
      html = (
        <Phone
          top="Se ve bajo"
          title={
            ms.length ? (
              <span className="ck-pchips">
                {ms.map((x) => (
                  <span className="ck-pchip" key={x.id}>
                    {x.name}
                  </span>
                ))}
              </span>
            ) : (
              "Ningún motivo"
            )
          }
        >
          <div className="ck-pc">
            <h5>{t.name || "Trabajo sin nombre"}</h5>
            {conOpciones(t.g) ? <PGroups g={t.g} /> : <span className="ck-pempty">Sin subtrabajos.</span>}
          </div>
        </Phone>
      );
    } else {
      cap = "Sin trabajos";
      html = (
        <Phone top="Se ve bajo" title="Ningún motivo">
          <p className="ck-pempty">Sin trabajos.</p>
        </Phone>
      );
    }
  } else if (k === "tipo") {
    const t = ck.tipo.find((x) => x.id === prev) ?? ck.tipo.find((x) => open.has(x.id)) ?? ck.tipo[0];
    const cat = t ? ck.catP.find((c) => c.id === t.cat) : undefined;
    cap = t ? `Tipo «${t.name || "Sin nombre"}»` : "Sin tipos";
    html = (
      <Phone top="Levantar un problema" title="Problema detectado">
        {t ? (
          <>
            <div className="ck-pc">
              <span className="gl">Categoría</span>
              <span className="ck-pchips">
                {ck.catP.map((c) => (
                  <span key={c.id} className={`ck-pchip ${c === cat ? "" : "off"}`}>
                    {c.name}
                  </span>
                ))}
              </span>
              <span className="gl">Tipo</span>
              <span className="ck-pchips">
                {ck.tipo
                  .filter((x) => x.cat === t.cat)
                  .map((x) => (
                    <span key={x.id} className={`ck-pchip ${x === t ? "" : "off"}`}>
                      {x.name}
                    </span>
                  ))}
              </span>
            </div>
            <div className="ck-pc">
              {t.g.length ? (
                <PGroups g={t.g} />
              ) : (
                <>
                  <span className="gl">¿Qué encontraste?</span>
                  <div className="ck-pta">El técnico escribe con sus palabras…</div>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="ck-pempty">Sin tipos.</p>
        )}
      </Phone>
    );
  } else if (k === "com") {
    cap = "Comentario interno en el acta";
    html = (
      <Phone top="Solo para coordinación" title="Comentario interno">
        <div className="ck-pc">
          {ck.com.length ? ck.com.map((e) => <POpt key={e.id} it={{ n: e.name, q: false }} />) : <p className="ck-pempty">Sin ítems.</p>}
          <div className="ck-pta">Escribe lo que coordinación debe saber…</div>
        </div>
        <div className="ck-pc">
          <span className="gl">Fotos y video</span>
          <span className="ck-pempty">No sale en el PDF ni en el correo al cliente.</span>
        </div>
      </Phone>
    );
  } else if (k === "car") {
    cap = "Responsable de tienda";
    html = (
      <Phone top="Acta" title="Quién recibe">
        <Cargos ck={ck} />
      </Phone>
    );
  } else if (k === "ges") {
    cap = "En Problemas, por cada falla";
    html = <Gestion ck={ck} />;
  } else if (k === "est") {
    cap = "En Problemas, al cambiar el estado";
    html = (
      <div className="ck-panelmock">
        <h5>Camino de un problema</h5>
        <div className="ck-flow">
          {ck.est.map((e, i) => (
            <Fragment key={e.id}>
              {i ? <i>→</i> : null}
              <span className={e.fix === 1 ? "a" : e.fix === 2 ? "z" : ""}>{e.name || "Sin nombre"}</span>
            </Fragment>
          ))}
        </div>
        <span className="ck-cap">Todos menos «{ck.est.find((e) => e.fix === 2)?.name || "Resuelto"}» cuentan como sin cerrar.</span>
      </div>
    );
  }
  return (
    <aside className={`ck-side${show ? " show" : ""}`} id="ckSide" aria-label="Vista previa">
      <p>
        <b>{k === "ges" || k === "est" ? "Así se ve en el panel" : "Así lo ve el técnico"}</b>
        {cap}
      </p>
      {html}
    </aside>
  );
}

function Gestion({ ck }: { ck: CK }) {
  const [hechos, setHechos] = useState<Set<string>>(() => new Set(ck.ges[0] ? [ck.ges[0].id] : []));
  const n = ck.ges.filter((g) => hechos.has(g.id)).length;
  return (
    <div className="ck-panelmock">
      <h5>Pasos de gestión</h5>
      {ck.ges.length ? (
        <>
          <ul className="pb-steps">
            {ck.ges.map((g) => (
              <li key={g.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={hechos.has(g.id)}
                    tabIndex={-1}
                    onChange={() => {
                      const s = new Set(hechos);
                      if (!s.delete(g.id)) s.add(g.id);
                      setHechos(s);
                    }}
                  />
                  {g.name || "Paso sin nombre"}
                </label>
              </li>
            ))}
          </ul>
          <span className="ck-cap">
            {n} de {ck.ges.length} hecho
          </span>
        </>
      ) : (
        <p className="ck-pempty">Sin pasos: el botón «Pasos» no aparece en Problemas.</p>
      )}
    </div>
  );
}
