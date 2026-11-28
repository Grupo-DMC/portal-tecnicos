"use client";

// «Mi cuenta» del panel: section[data-view="cuenta"] de panel-operacion.html, con sus
// clases (.mc-*) y sus textos. Habla con /api/me (datos), /api/me/foto, /api/me/password
// y /api/me/sesiones. Al guardar el nombre o la foto, el menú se actualiza al instante
// (evento «dmc:perfil», ver AdminSidebar) y luego se refresca desde el servidor.

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Icono from "@/components/ui/Icono";
import { Toast, useToast } from "@/components/ui/Toast";
import { Capa, Msg } from "@/components/admin/usuarios/comun";
import AvisosCuenta, { type DatosAvisosCuenta } from "@/components/admin/AvisosCuenta";
import { iniciales, prepararFotoPerfil } from "@/lib/ui/cuenta";
import { plural } from "@/lib/ui/plural";
import {
  ETIQUETA_FUERZA,
  FOTO_MAX_BYTES,
  MENSAJE,
  fuerzaClave,
  reglasClave,
  validarDatosCuenta,
  type DatosCuenta,
  type ErroresCuenta,
  type ListaSesiones,
} from "@/lib/contratos/cuenta";

export interface PerfilMenu {
  nombre: string;
  foto: string | null;
}

/** Avisa al menú lateral del nombre y la foto nuevos, sin esperar al servidor. */
function avisarMenu(p: PerfilMenu) {
  window.dispatchEvent(new CustomEvent<PerfilMenu>("dmc:perfil", { detail: p }));
}

const sinEspacios = (v: string) => v.replace(/\s/g, "");

async function pedir<T>(url: string, init?: RequestInit): Promise<{ status: number; datos: T }> {
  const r = await fetch(url, { cache: "no-store", ...init });
  let datos = {} as T;
  try {
    datos = (await r.json()) as T;
  } catch {
    // Sin cuerpo JSON (p. ej. 401 del proxy).
  }
  return { status: r.status, datos };
}

type RespuestaDatos = { ok: boolean; cuenta?: DatosCuenta; correoCambio?: boolean; errores?: ErroresCuenta; pideClave?: boolean; error?: string };
type RespuestaSesiones = ListaSesiones & { ok: boolean; cerradas?: number; error?: string };

export default function CuentaView({
  inicial,
  sesionesIniciales,
  avisos = null,
}: {
  inicial: DatosCuenta;
  sesionesIniciales: ListaSesiones;
  /** Solo con los avisos por correo activos en el servidor (no está en la demo). */
  avisos?: DatosAvisosCuenta | null;
}) {
  const router = useRouter();
  const { toast, aviso } = useToast();
  const [cuenta, setCuenta] = useState(inicial);

  // ── Datos ──
  const [n, setN] = useState(inicial.nombre);
  const [m, setM] = useState(inicial.email);
  const [t, setT] = useState(inicial.telefono);
  const [errDatos, setErrDatos] = useState<ErroresCuenta>({});
  const [guardado, setGuardado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [pideClave, setPideClave] = useState(false);
  const campoNombre = useRef<HTMLInputElement>(null);
  const sucio = n.trim() !== cuenta.nombre || m.trim() !== cuenta.email || sinEspacios(t) !== sinEspacios(cuenta.telefono);

  // ── Foto ──
  const [errFoto, setErrFoto] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const archivo2 = useRef<HTMLInputElement>(null);

  // ── Contraseña ──
  const [p0, setP0] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [ver, setVer] = useState(false);
  const [errClave, setErrClave] = useState<ErroresCuenta>({});
  const [cambiando, setCambiando] = useState(false);
  const reglas = reglasClave(p0, p1, p2, cuenta.email);
  const fuerza = fuerzaClave(p1);
  const claveLista = !!p0 && reglas.every(([ok]) => ok);

  // ── Sesiones ──
  const [sesiones, setSesiones] = useState(sesionesIniciales);
  const [cerrandoSes, setCerrandoSes] = useState(false);

  function deshacer() {
    setN(cuenta.nombre);
    setM(cuenta.email);
    setT(cuenta.telefono);
    setErrDatos({});
    campoNombre.current?.focus();
  }

  async function guardarDatos(e: FormEvent, actual?: string) {
    e.preventDefault();
    const errores = validarDatosCuenta({ nombre: n, email: m, telefono: t });
    setErrDatos(errores);
    setGuardado(false);
    if (Object.keys(errores).length || !sucio) return;
    setGuardando(true);
    const { datos } = await pedir<RespuestaDatos>("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nombre: n.trim(), email: m.trim().toLowerCase(), telefono: sinEspacios(t), actual }),
    }).catch(() => ({ datos: { ok: false, error: "No hay conexión con el servidor." } as RespuestaDatos }));
    setGuardando(false);
    if (datos.pideClave) {
      setPideClave(true);
      return;
    }
    if (!datos.ok || !datos.cuenta) {
      if (datos.errores?.actual) {
        setErrDatos({ actual: datos.errores.actual });
        return;
      }
      setErrDatos(datos.errores ?? { general: datos.error ?? "No se pudieron guardar los datos." });
      setPideClave(false);
      return;
    }
    const nueva = datos.cuenta;
    setPideClave(false);
    setCuenta(nueva);
    setN(nueva.nombre);
    setM(nueva.email);
    setT(nueva.telefono);
    setErrDatos({});
    setGuardado(true);
    avisarMenu({ nombre: nueva.nombre, foto: nueva.foto });
    aviso(datos.correoCambio ? `Datos guardados. Desde ahora entras con ${nueva.email}.` : "Datos guardados.");
    router.refresh();
  }

  async function subirFoto(file: File | undefined) {
    setErrFoto("");
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setErrFoto(MENSAJE.fotoTipo);
    if (file.size > FOTO_MAX_BYTES) return setErrFoto(MENSAJE.fotoPeso);
    setSubiendo(true);
    try {
      // Recorte cuadrado de 256 px, como la demo; el servidor lo comprueba.
      const recorte = await prepararFotoPerfil(file);
      const { datos } = await pedir<{ ok: boolean; foto?: string | null; error?: string }>("/api/me/foto", {
        method: "PUT",
        headers: { "content-type": recorte.type },
        body: recorte,
      });
      if (!datos.ok) return setErrFoto(datos.error ?? MENSAJE.fotoLeer);
      setCuenta((c) => ({ ...c, foto: datos.foto ?? null }));
      avisarMenu({ nombre: cuenta.nombre, foto: datos.foto ?? null });
      aviso("Foto actualizada.");
      router.refresh();
    } catch {
      setErrFoto(MENSAJE.fotoLeer);
    } finally {
      setSubiendo(false);
    }
  }

  async function quitarFoto() {
    setErrFoto("");
    const { datos } = await pedir<{ ok: boolean; error?: string }>("/api/me/foto", { method: "DELETE" });
    if (!datos.ok) return setErrFoto(datos.error ?? "No se pudo quitar la foto.");
    setCuenta((c) => ({ ...c, foto: null }));
    avisarMenu({ nombre: cuenta.nombre, foto: null });
    aviso("Foto quitada. Se ven tus iniciales.");
    archivo2.current?.focus();
    router.refresh();
  }

  async function cambiarClave(e: FormEvent) {
    e.preventDefault();
    if (!claveLista || cambiando) return;
    setCambiando(true);
    setErrClave({});
    const { datos } = await pedir<{ ok: boolean; errores?: ErroresCuenta; error?: string }>("/api/me/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actual: p0, nueva: p1, repetida: p2 }),
    }).catch(() => ({ datos: { ok: false, error: "No hay conexión con el servidor." } as { ok: boolean; errores?: ErroresCuenta; error?: string } }));
    setCambiando(false);
    if (!datos.ok) {
      setErrClave(datos.errores ?? { general: datos.error ?? "No se pudo cambiar la contraseña." });
      return;
    }
    setP0("");
    setP1("");
    setP2("");
    setVer(false);
    await recargarSesiones();
    aviso("Contraseña cambiada. Cerramos tu sesión en los demás equipos.");
  }

  async function recargarSesiones() {
    const { datos } = await pedir<RespuestaSesiones>("/api/me/sesiones").catch(() => ({ datos: null }));
    if (datos?.ok) setSesiones({ porEquipo: datos.porEquipo, sesiones: datos.sesiones });
  }

  async function cerrarSesiones(id?: string) {
    setCerrandoSes(true);
    const cual = id ? sesiones.sesiones.find((s) => s.id === id) : null;
    const { datos } = await pedir<RespuestaSesiones>(`/api/me/sesiones${id ? `?id=${encodeURIComponent(id)}` : ""}`, {
      method: "DELETE",
    }).catch(() => ({ datos: { ok: false, error: "No hay conexión con el servidor." } as RespuestaSesiones }));
    setCerrandoSes(false);
    if (!datos.ok) {
      aviso(datos.error ?? "No se pudo cerrar la sesión.");
      await recargarSesiones();
      return;
    }
    setSesiones({ porEquipo: datos.porEquipo, sesiones: datos.sesiones });
    if (cual) aviso(`Sesión cerrada en ${cual.nombre}.`);
    else if (datos.porEquipo) aviso(`Sesión cerrada en ${plural(datos.cerradas ?? 0, "equipo", "equipos")}.`);
    else aviso("Sesión cerrada en los demás equipos.");
  }

  const tipo = ver ? "text" : "password";
  const foto = cuenta.foto;

  return (
    <div className="dmc pagina">
      <div className="wrap">
        <section className="view mc" data-view="cuenta" aria-labelledby="mcTitle">
          <header className="top">
            <div>
              <h1 id="mcTitle">Mi cuenta</h1>
            </div>
          </header>

          <section className="mc-hero" aria-label="Tu perfil">
            <div className="mc-ava-wrap">
              <span className={`mc-ava${foto ? " has" : ""}`} id="mcAva" aria-hidden="true">
                {foto ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ruta propia con sesión; next/image no aporta acá
                  <img src={foto} alt="" width={112} height={112} />
                ) : (
                  iniciales(cuenta.nombre)
                )}
              </span>
              <label className="mc-ava-btn" title="Cambiar foto">
                <input
                  type="file"
                  id="mcFile"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr"
                  disabled={subiendo}
                  onChange={(e) => {
                    void subirFoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <Icono nombre="camara" />
                <span className="sr">Subir foto</span>
              </label>
            </div>
            <div className="mc-id">
              <div className="mc-name">
                <h2 id="mcName">{cuenta.nombre}</h2>
                <span className="pill prog">{cuenta.rol}</span>
              </div>
              <p className="mc-mail" id="mcMailShow">
                {cuenta.email}
              </p>
              <div className="mc-photo-acts">
                <label className="btn-out sm mc-up">
                  <input
                    ref={archivo2}
                    type="file"
                    id="mcFile2"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr"
                    disabled={subiendo}
                    onChange={(e) => {
                      void subirFoto(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  Subir foto
                </label>
                {foto ? (
                  <button className="link" type="button" id="mcRmPhoto" onClick={() => void quitarFoto()}>
                    Quitar foto
                  </button>
                ) : null}
                <span className="hint">JPG, PNG o WebP de hasta 2 MB.</span>
              </div>
              <Msg id="mcPhotoMsg" texto={errFoto} />
            </div>
            <dl className="mc-facts">
              <div>
                <dt>Último acceso</dt>
                <dd className="num" id="mcLast">
                  {cuenta.ultimoAcceso || "—"}
                </dd>
              </div>
              <div>
                <dt>Miembro desde</dt>
                <dd className="num">{cuenta.miembroDesde || "—"}</dd>
              </div>
              <div>
                <dt>Permisos</dt>
                <dd>{cuenta.permisos}</dd>
              </div>
            </dl>
          </section>

          <div className="mc-grid">
            <form className="pv-card mc-card" id="mcDatos" noValidate aria-labelledby="mcDT" onSubmit={(e) => void guardarDatos(e)}>
              <header className="pv-head">
                <div>
                  <h2 id="mcDT">Datos</h2>
                  <p>El correo es con el que entras al sistema.</p>
                </div>
                <span className="mc-saved" id="mcSaved" hidden={!guardado || sucio}>
                  Guardado
                </span>
              </header>
              <div className="mc-fields">
                <div className="fr">
                  <label htmlFor="mcN">Nombre</label>
                  <input
                    ref={campoNombre}
                    className="input"
                    id="mcN"
                    autoComplete="name"
                    maxLength={120}
                    value={n}
                    aria-invalid={errDatos.nombre ? true : undefined}
                    onChange={(e) => {
                      setN(e.target.value);
                      setErrDatos((x) => ({ ...x, nombre: undefined }));
                    }}
                  />
                  <Msg id="mcNMsg" texto={errDatos.nombre ?? ""} />
                </div>
                <div className="g2">
                  <div className="fr">
                    <label htmlFor="mcM">Correo</label>
                    <input
                      className="input"
                      id="mcM"
                      type="email"
                      autoComplete="email"
                      maxLength={160}
                      value={m}
                      aria-invalid={errDatos.email ? true : undefined}
                      onChange={(e) => {
                        setM(e.target.value);
                        setErrDatos((x) => ({ ...x, email: undefined }));
                      }}
                    />
                    <Msg id="mcMMsg" texto={errDatos.email ?? ""} />
                  </div>
                  <div className="fr">
                    <label htmlFor="mcT">
                      Teléfono <span className="opt">opcional</span>
                    </label>
                    <div className="phone">
                      <span>+56</span>
                      <input
                        className="input"
                        id="mcT"
                        inputMode="numeric"
                        placeholder="9 1234 5678"
                        autoComplete="tel-national"
                        maxLength={14}
                        value={t}
                        aria-invalid={errDatos.telefono ? true : undefined}
                        onChange={(e) => {
                          setT(e.target.value);
                          setErrDatos((x) => ({ ...x, telefono: undefined }));
                        }}
                      />
                    </div>
                    <Msg id="mcTMsg" texto={errDatos.telefono ?? ""} />
                  </div>
                </div>
                <Msg id="mcDMsg" texto={errDatos.general ?? ""} />
              </div>
              <footer className="mc-foot">
                <span className="hint" id="mcDirty">
                  {sucio ? "Tienes cambios sin guardar." : ""}
                </span>
                <button className="btn-out sm" type="button" id="mcUndo" hidden={!sucio} onClick={deshacer}>
                  Deshacer
                </button>
                <button className="btn-pri" type="submit" id="mcSave" disabled={!sucio || guardando}>
                  Guardar datos
                </button>
              </footer>
            </form>

            <form className="pv-card mc-card" id="mcPass" noValidate aria-labelledby="mcPT" onSubmit={(e) => void cambiarClave(e)}>
              <header className="pv-head">
                <div>
                  <h2 id="mcPT">Contraseña</h2>
                  <p>Al cambiarla se cierran tus sesiones en otros equipos.</p>
                </div>
              </header>
              <div className="mc-fields">
                <div className="fr">
                  <label htmlFor="mcP0">Contraseña actual</label>
                  <input
                    className="input"
                    id="mcP0"
                    type={tipo}
                    autoComplete="current-password"
                    value={p0}
                    aria-invalid={errClave.actual ? true : undefined}
                    onChange={(e) => {
                      setP0(e.target.value);
                      setErrClave((x) => ({ ...x, actual: undefined }));
                    }}
                  />
                  <Msg id="mcP0Msg" texto={errClave.actual ?? ""} />
                </div>
                <div className="g2">
                  <div className="fr">
                    <label htmlFor="mcP1">Contraseña nueva</label>
                    <input
                      className="input"
                      id="mcP1"
                      type={tipo}
                      autoComplete="new-password"
                      aria-describedby="mcRules"
                      value={p1}
                      onChange={(e) => {
                        setP1(e.target.value);
                        setErrClave((x) => ({ ...x, nueva: undefined, general: undefined }));
                      }}
                    />
                  </div>
                  <div className="fr">
                    <label htmlFor="mcP2">Repite la nueva</label>
                    <input
                      className="input"
                      id="mcP2"
                      type={tipo}
                      autoComplete="new-password"
                      value={p2}
                      onChange={(e) => setP2(e.target.value)}
                    />
                  </div>
                </div>
                <div className="mc-meter" aria-hidden="true" data-l={ETIQUETA_FUERZA[fuerza]}>
                  <i id="mcBar" className={`lv${fuerza}`} style={{ width: `${[0, 33, 66, 100][fuerza]}%` }} />
                </div>
                <ul className="mc-rules" id="mcRules" aria-live="polite">
                  {reglas.map(([ok, l]) => (
                    <li key={l} className={ok ? "ok" : undefined}>
                      <span aria-hidden="true">{ok ? "✓" : "·"}</span>
                      {l}
                      <span className="sr">{ok ? ": cumple" : ": falta"}</span>
                    </li>
                  ))}
                </ul>
                <label className="mini-check">
                  <input type="checkbox" id="mcShow" checked={ver} onChange={(e) => setVer(e.target.checked)} /> Mostrar las contraseñas
                </label>
                <Msg id="mcPMsg" texto={errClave.nueva ?? errClave.general ?? ""} />
              </div>
              <footer className="mc-foot">
                <span className="hint" />
                <button className="btn-pri" type="submit" id="mcPSave" disabled={!claveLista || cambiando}>
                  Cambiar contraseña
                </button>
              </footer>
            </form>

            <section className="pv-card mc-card mc-wide" aria-labelledby="mcST">
              <header className="pv-head">
                <div>
                  <h2 id="mcST">Dónde tienes la sesión abierta</h2>
                  <p>Si no reconoces un equipo, cierra la sesión ahí y cambia tu contraseña.</p>
                </div>
                <button
                  className="btn-out sm"
                  type="button"
                  id="mcKill"
                  disabled={cerrandoSes || (sesiones.porEquipo && sesiones.sesiones.length <= 1)}
                  onClick={() => void cerrarSesiones()}
                >
                  Cerrar en los demás equipos
                </button>
              </header>
              <ul className="mc-sess" id="mcSess">
                {sesiones.sesiones.map((s) => (
                  <li key={s.id} className={s.actual ? "cur" : undefined}>
                    <span className="mc-dev" aria-hidden="true">
                      <Icono nombre={s.tipo === "phone" ? "celular" : "pc"} />
                    </span>
                    <span className="mc-sn">
                      <b>{s.nombre}</b>
                      <small>{s.detalle}</small>
                    </span>
                    <span className="mc-when">{s.actual ? <span className="pill ok">Activa ahora</span> : s.cuando}</span>
                    {s.actual ? null : (
                      <button className="link" type="button" data-mckill={s.id} disabled={cerrandoSes} onClick={() => void cerrarSesiones(s.id)}>
                        Cerrar sesión
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            {avisos ? (
              <div className="mc-wide">
                <AvisosCuenta datos={avisos} aviso={aviso} />
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {pideClave ? (
        <ClaveParaCorreo
          correo={m.trim().toLowerCase()}
          error={errDatos.actual ?? ""}
          enviando={guardando}
          onCerrar={() => {
            setPideClave(false);
            setErrDatos((x) => ({ ...x, actual: undefined }));
          }}
          onEnviar={(e, clave) => void guardarDatos(e, clave)}
        />
      ) : null}
      <Toast texto={toast} variante="panel" />
    </div>
  );
}

/** Cambiar el correo con que se entra pide la contraseña actual (decisión del usuario; no está en la demo). */
function ClaveParaCorreo({
  correo,
  error,
  enviando,
  onCerrar,
  onEnviar,
}: {
  correo: string;
  error: string;
  enviando: boolean;
  onCerrar: () => void;
  onEnviar: (e: FormEvent, clave: string) => void;
}) {
  const [clave, setClave] = useState("");
  return (
    <Capa id="mMcClave" clase="modal sm mc-clave" tituloId="mMcClaveT" onCerrar={onCerrar}>
      <form className="m-form" noValidate onSubmit={(e) => onEnviar(e, clave)}>
        <header className="m-head">
          <h2 id="mMcClaveT">Confirma con tu contraseña</h2>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <p>
            Desde ahora entrarás con <b>{correo}</b>.
          </p>
          <div className="fr">
            <label htmlFor="mcCC">Contraseña actual</label>
            <input
              className="input"
              id="mcCC"
              type="password"
              autoComplete="current-password"
              value={clave}
              aria-invalid={error ? true : undefined}
              onChange={(e) => setClave(e.target.value)}
            />
            <Msg id="mcCCMsg" texto={error} />
          </div>
        </div>
        <footer className="m-foot">
          <button className="btn-out" type="button" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-pri" type="submit" disabled={!clave || enviando}>
            Cambiar correo
          </button>
        </footer>
      </form>
    </Capa>
  );
}
