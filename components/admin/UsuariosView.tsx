"use client";

// Usuarios: section[data-view="usuarios"] de panel-operacion.html (renderUsuarios
// y su estado usS). Cuatro pestañas —Cuentas, Técnicos, Contraseñas pedidas y
// Roles y permisos—; cada una aparece solo si el rol de quien mira la puede usar.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Icono from "@/components/ui/Icono";
import SelectBuscable from "@/components/ui/SelectBuscable";
import { Toast, useToast } from "@/components/ui/Toast";
import { atenderSolicitudPasswordAction, descartarSolicitudPasswordAction } from "@/app/actions/admin";
import { eliminarRolAction } from "@/app/actions/maestros";
import { PERMISOS_DEL_EDITOR, TODOS_LOS_PERMISOS_CELULAR } from "@/lib/permisos";
import { puede, useReferencias } from "@/lib/ui/referencias";
import { ocultarRut } from "@/lib/ui/reservado";
import { plural } from "@/lib/ui/plural";
import { rolDelPanel, tieneRolTecnico } from "@/lib/roles";
import type { Rol, RolUsuario, SolicitudPassword, Tecnico, Usuario } from "@/lib/types";
import CuentaHoja, { DESC_ADMIN, type PrecargaCuenta } from "@/components/admin/usuarios/CuentaHoja";
import TecnicoModal from "@/components/admin/usuarios/TecnicoModal";
import RolHoja, { type EdicionRol } from "@/components/admin/usuarios/RolHoja";
import ClaveTemporal from "@/components/admin/usuarios/ClaveTemporal";
import { IC, cuando, esCuentaDePrueba, iniciales, nombreCorto, normV, telefonoVisible } from "@/components/admin/usuarios/comun";

type Pestana = "cuentas" | "tecnicos" | "contrasenas" | "roles";
const ORDEN: Pestana[] = ["cuentas", "tecnicos", "contrasenas", "roles"];
const esPestana = (v: string | null): v is Pestana => ORDEN.includes(v as Pestana);

const PH: Record<Pestana, string> = {
  cuentas: "Buscar correo, rol o técnico…",
  tecnicos: "Buscar nombre, RUT o correo…",
  contrasenas: "Buscar por correo…",
  roles: "Buscar rol…",
};

/** La fila de Administrador: no es un rol de la base, es el acceso total. */
const ADMIN_ID = 0;

type Dialogo =
  | { tipo: "cuenta"; cuenta: Usuario | null; precarga?: PrecargaCuenta }
  | { tipo: "tecnico"; tecnico: Tecnico | null }
  | { tipo: "rol"; edicion: EdicionRol }
  | { tipo: "clave"; email: string; clave: string };

export default function UsuariosView({
  usuarios,
  tecnicos,
  solicitudes,
  roles,
  permisosCelular,
  agenda,
  yoId,
  vistaInicial = "cuentas",
}: {
  usuarios: Usuario[];
  tecnicos: Tecnico[];
  solicitudes: SolicitudPassword[];
  /** Los roles del panel (sin Administrador, que es fijo). */
  roles: Rol[];
  /** Lo que pueden hacer los técnicos desde el celular. */
  permisosCelular: string[];
  /** Visitas programadas por técnico. */
  agenda: Record<number, number>;
  /** La cuenta de quien mira: lleva la marca «Tú» y no se cambia el rol ni se desactiva. */
  yoId: number;
  vistaInicial?: Pestana;
}) {
  const ref = useReferencias();
  const router = useRouter();
  const params = useSearchParams();
  const { toast, aviso } = useToast();

  const ver: Record<Pestana, boolean> = {
    cuentas: puede(ref, "usuarios.ver"),
    tecnicos: puede(ref, "tecnicos.ver"),
    contrasenas: puede(ref, "usuarios.contrasenas"),
    roles: puede(ref, "usuarios.roles"),
  };
  const [elegida, setElegida] = useState<Pestana>(vistaInicial);
  // Si la pestaña pedida no se puede abrir, cae en la primera que sí.
  const tab: Pestana = ver[elegida] ? elegida : ORDEN.find((p) => ver[p]) ?? "cuentas";

  const [q, setQ] = useState("");
  const [est, setEst] = useState<"" | "activo" | "inactivo">("");
  const [showRut, setShowRut] = useState(false);
  const [cerradas, setCerradas] = useState(false);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  /** El rol cuyo ícono de borrar ya se apretó una vez (doble confirmación). */
  const [seguro, setSeguro] = useState<number | null>(null);
  const tiempoSeguro = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const tabs = useRef<HTMLElement>(null);

  // La campanita y los enlaces llegan con ?vista=…: si ya estaba abierta la página, cambia de pestaña.
  const vistaUrl = params.get("vista");
  useEffect(() => {
    if (esPestana(vistaUrl)) setElegida(vistaUrl);
  }, [vistaUrl]);
  useEffect(() => () => {
    if (tiempoSeguro.current) clearTimeout(tiempoSeguro.current);
  }, []);

  function irA(p: Pestana, busqueda = "") {
    setElegida(p);
    setQ(busqueda);
    window.history.replaceState(null, "", `?vista=${p}`);
    requestAnimationFrame(() => tabs.current?.querySelector<HTMLElement>(`[data-ustab="${p}"]`)?.focus());
  }

  const rolDe = (id: number | null | undefined) => roles.find((r) => r.id === id);
  const tecDe = (id: number | null | undefined) => tecnicos.find((t) => t.id === id);
  const cuentaDe = (s: SolicitudPassword) =>
    usuarios.find((u) => u.id === s.usuarioId) ?? usuarios.find((u) => u.email.toLowerCase() === s.email.toLowerCase());
  const nombreRol = (u: Pick<Usuario, "roles" | "rolId">) => {
    const p = rolDelPanel(u.roles);
    return p === "ADMIN" ? "Administrador" : p === "COORDINADOR" ? rolDe(u.rolId)?.nombre ?? "Coordinador" : "";
  };
  const admins = usuarios.filter((u) => rolDelPanel(u.roles) === "ADMIN").length;
  const pendientes = solicitudes.filter((s) => s.estado === "PENDIENTE");
  const nRoles = roles.length + 1;

  /** Las etiquetas de acceso de una cuenta (roleChips de la demo). */
  const chips = (u: Pick<Usuario, "roles" | "rolId">) => {
    const p = rolDelPanel(u.roles);
    return (
      <span className="us-roles">
        {p ? <span className={`us-role${p === "ADMIN" ? " admin" : ""}`}>{nombreRol(u)}</span> : <span className="us-role cel">Solo celular</span>}
        {p && tieneRolTecnico(u.roles) ? <span className="us-role cel">Técnico</span> : null}
      </span>
    );
  };

  function hecho(texto: string) {
    setDialogo(null);
    aviso(texto);
    router.refresh();
  }

  async function darClave(s: SolicitudPassword) {
    setOcupado(s.id);
    const res = await atenderSolicitudPasswordAction(s.id);
    setOcupado(null);
    if (!res.ok || !res.clave) return aviso(res.error ?? "No se pudo dar la contraseña.");
    setDialogo({ tipo: "clave", email: s.email, clave: res.clave });
    router.refresh();
  }

  async function descartar(s: SolicitudPassword) {
    setOcupado(s.id);
    const res = await descartarSolicitudPasswordAction(s.id);
    setOcupado(null);
    if (!res.ok) return aviso(res.error ?? "No se pudo descartar.");
    aviso(`Solicitud de ${s.email} descartada.`);
    router.refresh();
  }

  async function borrarRol(r: Rol) {
    if (r.usuarios) {
      aviso(`No se puede eliminar ${r.nombre}: ${plural(r.usuarios, "cuenta lo usa", "cuentas lo usan")}. Cámbiales el rol primero en Cuentas.`);
      return;
    }
    if (r.esSistema) {
      aviso(`${r.nombre} es un rol del sistema: no se puede eliminar.`);
      return;
    }
    if (seguro !== r.id) {
      setSeguro(r.id);
      aviso(`Presiona de nuevo para eliminar el rol ${r.nombre}.`);
      if (tiempoSeguro.current) clearTimeout(tiempoSeguro.current);
      tiempoSeguro.current = setTimeout(() => setSeguro(null), 4000);
      return;
    }
    setSeguro(null);
    const res = await eliminarRolAction(r.id);
    if (!res.ok) return aviso(res.error ?? "No se pudo eliminar.");
    aviso(`Rol ${r.nombre} eliminado.`);
    router.refresh();
  }

  const nq = normV(q.trim());

  const cuentas = useMemo(
    () =>
      usuarios
        .filter(
          (u) =>
            (!est || (est === "activo") === u.activo) &&
            (!nq ||
              [u.email, nombreRol(u) || "celular", tieneRolTecnico(u.roles) && u.tecnicoId ? nombreCorto(tecDe(u.tecnicoId) ?? { nombres: "", apellidoPaterno: "" }) : ""].some((x) =>
                normV(x).includes(nq)
              ))
        )
        .sort((a, b) => Number(!a.activo) - Number(!b.activo) || a.email.localeCompare(b.email)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [usuarios, est, nq, roles, tecnicos]
  );

  const listaTecnicos = useMemo(
    () =>
      tecnicos
        .filter((t) => !nq || [nombreCorto(t), t.apellidoMaterno, t.rut, t.email].some((x) => normV(x).includes(nq)))
        .sort((a, b) => Number(!a.activo) - Number(!b.activo) || nombreCorto(a).localeCompare(nombreCorto(b), "es")),
    [tecnicos, nq]
  );

  const listaSolicitudes = solicitudes
    .filter((s) => (cerradas || s.estado === "PENDIENTE") && (!nq || normV(s.email).includes(nq)))
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));

  const listaRoles = roles.filter((r) => !nq || normV(r.nombre).includes(nq));
  const verAdmin = !nq || normV("Administrador").includes(nq);

  const nuevo: Record<Pestana, { label: string; permiso: string; abrir: () => void }> = {
    cuentas: { label: "Nuevo usuario", permiso: "usuarios.crear", abrir: () => setDialogo({ tipo: "cuenta", cuenta: null }) },
    tecnicos: { label: "Nuevo técnico", permiso: "tecnicos.crear", abrir: () => setDialogo({ tipo: "tecnico", tecnico: null }) },
    contrasenas: { label: "Nuevo usuario", permiso: "usuarios.crear", abrir: () => setDialogo({ tipo: "cuenta", cuenta: null }) },
    roles: { label: "Nuevo rol", permiso: "usuarios.roles", abrir: () => setDialogo({ tipo: "rol", edicion: { tipo: "rol", rol: null } }) },
  };
  const boton = nuevo[tab];
  const editarCuentas = puede(ref, "usuarios.editar");
  const editarTecnicos = puede(ref, "tecnicos.editar");
  const crearCuentas = puede(ref, "usuarios.crear");

  return (
    <div className="dmc pagina">
      <div className="wrap us">
        <header className="top">
          <div>
            <h1 id="usTitle">Usuarios</h1>
            <p id="usSub">
              {plural(usuarios.filter((u) => u.activo).length, "cuenta activa", "cuentas activas")},{" "}
              {plural(tecnicos.filter((t) => t.activo).length, "técnico activo", "técnicos activos")} y {plural(nRoles, "rol", "roles")}.
            </p>
          </div>
          {puede(ref, boton.permiso) ? (
            <div className="v-actions">
              <button className="btn-pri" type="button" id="usNewBtn" onClick={boton.abrir}>
                <Icono nombre="mas" />
                <span id="usNewLbl">{boton.label}</span>
              </button>
            </div>
          ) : null}
        </header>

        {ver.contrasenas && pendientes.length ? (
          <div className="us-alert" id="usAlert" role="status">
            <span className="us-alert-ic" aria-hidden="true">
              !
            </span>
            <span>
              <b>{plural(pendientes.length, "contraseña pedida espera", "contraseñas pedidas esperan")} respuesta</b>
              <small>{pendientes.map((s) => s.email).join(", ")}</small>
            </span>
            <button className="btn-out sm" type="button" data-ustab="contrasenas" onClick={() => irA("contrasenas")}>
              Atender
            </button>
          </div>
        ) : null}

        <nav className="us-tabs" role="tablist" aria-label="Secciones de usuarios" id="usTabs" ref={tabs}>
          {(
            [
              ["cuentas", "Cuentas", usuarios.length],
              ["tecnicos", "Técnicos", tecnicos.length],
              ["contrasenas", "Contraseñas pedidas", pendientes.length],
              ["roles", "Roles y permisos", nRoles],
            ] as [Pestana, string, number][]
          )
            .filter(([k]) => ver[k])
            .map(([k, l, n]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} data-ustab={k} onClick={() => irA(k)}>
                {l}
                <span className={`num${k === "contrasenas" && n ? " hot" : ""}`}>{n}</span>
              </button>
            ))}
        </nav>

        <section className="v-card" role="tabpanel" aria-labelledby="usTabs">
          <div className="v-bar">
            <label className="v-search su-search">
              <Icono nombre="buscar" />
              <span className="sr" id="usQLbl">
                {PH[tab]}
              </span>
              <input id="usQ" type="search" autoComplete="off" placeholder={PH[tab]} value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <div className="v-tools" id="usTools">
              {tab === "cuentas" ? (
                <label className="cl-sort">
                  <span className="sr">Estado</span>
                  <SelectBuscable
                    id="usEst"
                    className="sm"
                    valor={est}
                    opciones={[
                      { v: "", t: "Todas" },
                      { v: "activo", t: "Activas" },
                      { v: "inactivo", t: "Inactivas" },
                    ]}
                    onChange={(v) => setEst(v as typeof est)}
                    buscar={false}
                  />
                </label>
              ) : tab === "tecnicos" ? (
                <label className="mini-check">
                  <input type="checkbox" id="usRut" checked={showRut} onChange={(e) => setShowRut(e.target.checked)} /> Mostrar RUT completos
                </label>
              ) : tab === "contrasenas" ? (
                <button className={`v-fbtn${cerradas ? " on" : ""}`} type="button" id="usClosed" aria-pressed={cerradas} onClick={() => setCerradas((c) => !c)}>
                  {cerradas ? "Ver solo las pendientes" : "Ver también las cerradas"}
                </button>
              ) : null}
            </div>
          </div>

          <div id="usBody">
            {tab === "cuentas" ? (
              <div className="v-table-wrap">
                <table className="vt us-t">
                  <thead>
                    <tr>
                      <th scope="col">Cuenta</th>
                      <th scope="col">Acceso</th>
                      <th scope="col">Técnico vinculado</th>
                      <th scope="col">Último acceso</th>
                      <th scope="col">Estado</th>
                      <th scope="col" className="r">
                        <span className="sr">Editar</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {cuentas.length ? (
                      cuentas.map((u) => {
                        const t = tieneRolTecnico(u.roles) ? tecDe(u.tecnicoId) : undefined;
                        const admin = rolDelPanel(u.roles) === "ADMIN";
                        const prueba = esCuentaDePrueba(u.email);
                        return (
                          <tr key={u.id} className={u.activo ? undefined : "off"}>
                            <td>
                              <span className="cl-who">
                                <span className={`us-av${admin ? " admin" : ""}`} aria-hidden="true">
                                  {u.email[0]?.toUpperCase()}
                                </span>
                                <span>
                                  <b className="us-mail">{u.email}</b>
                                  {u.id === yoId ? <span className="us-me">Tú</span> : null}
                                  {prueba ? <span className="flag warn">{admin ? "Prueba con rol administrador" : "Cuenta de prueba"}</span> : null}
                                </span>
                              </span>
                            </td>
                            <td>{chips(u)}</td>
                            <td>
                              {t ? (
                                <span className="us-tec">
                                  <span className="mini-av" aria-hidden="true">
                                    {iniciales(nombreCorto(t))}
                                  </span>
                                  {nombreCorto(t)}
                                </span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td className="num muted" suppressHydrationWarning>
                              {u.ultimoAccesoEn ? cuando(u.ultimoAccesoEn) : "Nunca"}
                            </td>
                            <td>
                              <span className={`pill ${u.activo ? "ok" : "off"}`}>{u.activo ? "Activa" : "Inactiva"}</span>
                              {!u.activo && u.motivoInactivo ? <span className="sub">{u.motivoInactivo}</span> : null}
                            </td>
                            <td className="r">
                              {editarCuentas ? (
                                <button
                                  className="icon-btn sm"
                                  type="button"
                                  aria-label={`Editar ${u.email}`}
                                  onClick={() => setDialogo({ tipo: "cuenta", cuenta: u })}
                                >
                                  {IC.editSolo}
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="v-empty">
                          No hay cuentas con esa búsqueda.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : null}

            {tab === "tecnicos" ? (
              <div className="us-cards">
                {listaTecnicos.length ? (
                  listaTecnicos.map((t) => {
                    const cuenta = usuarios.find((u) => u.tecnicoId === t.id && tieneRolTecnico(u.roles));
                    const vis = agenda[t.id] ?? 0;
                    const tel = telefonoVisible(t.telefono);
                    const completo = [t.nombres, t.apellidoPaterno, t.apellidoMaterno].filter(Boolean).join(" ");
                    return (
                      <article key={t.id} className={`us-tc${t.activo ? "" : " off"}`} aria-label={completo}>
                        <header>
                          <span className="us-tav" aria-hidden="true">
                            {iniciales(nombreCorto(t))}
                          </span>
                          <span className="us-tn">
                            <b>{completo}</b>
                            <small className="num">RUT {showRut ? t.rut : ocultarRut(t.rut)}</small>
                          </span>
                          <span className={`pill ${t.activo ? "ok" : "off"}`}>{t.activo ? "Activo" : "Inactivo"}</span>
                        </header>
                        <dl>
                          <div>
                            <dt>Correo</dt>
                            <dd>{t.email}</dd>
                          </div>
                          <div>
                            <dt>Teléfono</dt>
                            <dd className="num">{tel ?? <span className="muted">Sin teléfono</span>}</dd>
                          </div>
                          <div>
                            <dt>Cuenta</dt>
                            <dd>
                              {cuenta ? (
                                `${cuenta.activo ? "Activa" : "Inactiva"}${rolDelPanel(cuenta.roles) ? `, también ${nombreRol(cuenta)}` : ", solo celular"}`
                              ) : (
                                <span className="muted">Sin cuenta: no puede entrar</span>
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt>Agenda</dt>
                            <dd>{plural(vis, "visita programada", "visitas programadas")}</dd>
                          </div>
                        </dl>
                        {!t.activo ? (
                          <p className="us-why">{t.motivoInactivo || "Sin motivo registrado: se desactivó antes de que el sistema lo pidiera."}</p>
                        ) : null}
                        {(!cuenta && crearCuentas) || editarTecnicos ? (
                          <footer>
                            {!cuenta && crearCuentas ? (
                              <button
                                className="link"
                                type="button"
                                onClick={() => setDialogo({ tipo: "cuenta", cuenta: null, precarga: { email: t.email, tecnicoId: t.id } })}
                              >
                                Crearle una cuenta
                              </button>
                            ) : null}
                            {editarTecnicos ? (
                              <button className="btn-out sm" type="button" onClick={() => setDialogo({ tipo: "tecnico", tecnico: t })}>
                                {IC.edit}Editar
                              </button>
                            ) : null}
                          </footer>
                        ) : null}
                      </article>
                    );
                  })
                ) : (
                  <p className="v-empty">No hay técnicos con esa búsqueda.</p>
                )}
              </div>
            ) : null}

            {tab === "contrasenas" ? (
              listaSolicitudes.length ? (
                <ul className="us-req">
                  {listaSolicitudes.map((s) => {
                    const c = cuentaDe(s);
                    const roles_: RolUsuario[] | null = c?.roles ?? s.usuarioRoles;
                    return (
                      <li key={s.id} className={s.estado.toLowerCase()}>
                        <span className="us-av" aria-hidden="true">
                          {s.email[0]?.toUpperCase()}
                        </span>
                        <span className="us-rq">
                          <b>{s.email}</b>
                          <span>{roles_ ? chips({ roles: roles_, rolId: c?.rolId ?? null }) : <span className="flag warn">Sin cuenta con ese correo</span>}</span>
                          {s.mensaje ? <q>{s.mensaje}</q> : null}
                          <small className="num" suppressHydrationWarning>
                            Pedida {cuando(s.creadoEn)}
                          </small>
                        </span>
                        <span className="us-ra">
                          {s.estado === "PENDIENTE" ? (
                            <>
                              {s.usuarioId !== null && s.administrable ? (
                                <button className="btn-pri sm" type="button" disabled={ocupado === s.id} onClick={() => darClave(s)}>
                                  Dar contraseña temporal
                                </button>
                              ) : null}
                              <button className="btn-out sm" type="button" disabled={ocupado === s.id} onClick={() => descartar(s)}>
                                Descartar
                              </button>
                            </>
                          ) : (
                            <span className={`pill ${s.estado === "ATENDIDA" ? "ok" : "off"}`}>{s.estado === "ATENDIDA" ? "Atendida" : "Descartada"}</span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="ntf-empty">
                  <b>Nada pendiente</b>
                </div>
              )
            ) : null}

            {tab === "roles" ? (
              <>
                <ul className="us-roles-l">
                  {verAdmin ? (
                    <li key={ADMIN_ID}>
                      <span className="us-rn">
                        <b>Administrador</b>
                        <small>{DESC_ADMIN}</small>
                      </span>
                      <span className="us-rbar" title={`${PERMISOS_DEL_EDITOR.length} de ${PERMISOS_DEL_EDITOR.length} permisos`}>
                        <span>
                          <i style={{ width: "100%" }} />
                        </span>
                        <small className="num">Todos</small>
                      </span>
                      <span className="us-ru num">
                        <button className="link" type="button" onClick={() => irA("cuentas", "Administrador")}>
                          {plural(admins, "usuario", "usuarios")}
                        </button>
                      </span>
                      <span className="us-ra">
                        <span className="muted us-lock">No se edita</span>
                      </span>
                    </li>
                  ) : null}
                  {listaRoles.map((r) => {
                    const pc = PERMISOS_DEL_EDITOR.filter((p) => r.permisos.includes(p)).length;
                    return (
                      <li key={r.id}>
                        <span className="us-rn">
                          <b>{r.nombre}</b>
                          <small>{r.descripcion || "Sin descripción"}</small>
                        </span>
                        <span className="us-rbar" title={`${pc} de ${PERMISOS_DEL_EDITOR.length} permisos`}>
                          <span>
                            <i style={{ width: `${(pc / PERMISOS_DEL_EDITOR.length) * 100}%` }} />
                          </span>
                          <small className="num">
                            {pc} de {PERMISOS_DEL_EDITOR.length}
                          </small>
                        </span>
                        <span className="us-ru num">
                          <button className="link" type="button" onClick={() => irA("cuentas", r.nombre)}>
                            {plural(r.usuarios, "usuario", "usuarios")}
                          </button>
                        </span>
                        <span className="us-ra">
                          <button
                            className={`icon-btn sm${seguro === r.id ? " sure" : ""}`}
                            type="button"
                            aria-label={`Eliminar el rol ${r.nombre}`}
                            onClick={() => borrarRol(r)}
                          >
                            {IC.borrar}
                          </button>
                          <button className="btn-out sm" type="button" onClick={() => setDialogo({ tipo: "rol", edicion: { tipo: "rol", rol: r } })}>
                            {IC.edit}Editar
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <div className="us-mob">
                  <span className="us-mob-ic" aria-hidden="true">
                    {IC.celular}
                  </span>
                  <span>
                    <b>Permisos del celular</b>
                    <small>Lo que puede hacer cualquier técnico desde la app. Ven solo sus propias visitas, sin importar esto.</small>
                  </span>
                  <span className="us-rbar">
                    <span>
                      <i style={{ width: `${(permisosCelular.length / TODOS_LOS_PERMISOS_CELULAR.length) * 100}%` }} />
                    </span>
                    <small className="num">
                      {permisosCelular.length} de {TODOS_LOS_PERMISOS_CELULAR.length}
                    </small>
                  </span>
                  <button className="btn-out sm" type="button" onClick={() => setDialogo({ tipo: "rol", edicion: { tipo: "celular" } })}>
                    {IC.edit}Editar
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </section>
      </div>

      {dialogo?.tipo === "cuenta" ? (
        <CuentaHoja
          cuenta={dialogo.cuenta}
          precarga={dialogo.precarga}
          usuarios={usuarios}
          tecnicos={tecnicos}
          roles={roles}
          yoId={yoId}
          onCerrar={() => setDialogo(null)}
          onHecho={hecho}
          onAviso={aviso}
        />
      ) : null}
      {dialogo?.tipo === "tecnico" ? (
        <TecnicoModal tecnico={dialogo.tecnico} tecnicos={tecnicos} onCerrar={() => setDialogo(null)} onHecho={hecho} onAviso={aviso} />
      ) : null}
      {dialogo?.tipo === "rol" ? (
        <RolHoja
          edicion={dialogo.edicion}
          roles={roles}
          permisosCelular={permisosCelular}
          cuentasTecnico={usuarios.filter((u) => tieneRolTecnico(u.roles)).length}
          onCerrar={() => setDialogo(null)}
          onHecho={hecho}
          onAviso={aviso}
        />
      ) : null}
      {dialogo?.tipo === "clave" ? (
        <ClaveTemporal email={dialogo.email} clave={dialogo.clave} onCerrar={() => setDialogo(null)} onAviso={aviso} />
      ) : null}
      <Toast texto={toast} variante="panel" />
    </div>
  );
}
