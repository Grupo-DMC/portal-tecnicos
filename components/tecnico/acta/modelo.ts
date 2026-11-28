// El modelo del formulario del acta (tfNew, tfStore, tfLoad, tfStatus,
// tfPending y tfCheck de panel-operacion.html), sin React.

import type { TfChecklist, TfClave, TfDatos, TfGrupo, TfOpcion, TfSel, TfVisita } from "@/lib/contratos/tecnico";
import { fmtRut, rutDvCorrecto, rutLimpio } from "@/lib/ui/formato";

export const TF_SECS: [TfClave, string, "p3" | "p4" | "p5" | null][] = [
  ["s1", "Sucursal y responsable", null],
  ["s2", "Motivo y trabajo realizado", null],
  ["s3", "Problemas detectados", "p3"],
  ["s4", "Comentario interno", "p4"],
  ["s5", "Fotos y video del trabajo", "p5"],
  ["s6", "Firma de la tienda", null],
];

export type Modo = "nuevo" | "corregir";

/* ---------- Utilidades de la demo ---------- */

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
/** `rutValid`: cuerpo de 7 u 8 dígitos y dígito verificador correcto. */
export const rutValido = (v: string) => /^\d{7,8}$/.test(rutLimpio(v).slice(0, -1)) && rutDvCorrecto(v);
export const rutFormat = (v: string) => fmtRut(v);
export const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
/** «9 1234 5678» a partir de los dígitos (telFmt). */
export function telFmt(d: string): string {
  d = String(d).replace(/\D/g, "");
  return d.length === 9 ? `${d[0]} ${d.slice(1, 5)} ${d.slice(5)}` : d;
}
/** Lo guardado («+56 9 6620 1188») → los dígitos que van después de «+56». */
export const telDigitos = (t: string | null | undefined) => {
  const d = String(t ?? "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("56") ? d.slice(2) : d;
};

export const req = (ck: TfChecklist, r: "p3" | "p4" | "p5" | null) => !r || ck.req[r];
export const trabajoDe = (ck: TfChecklist, codigo: string) => ck.trabajos.find((t) => t.codigo === codigo);
export const tipoDe = (ck: TfChecklist, codigo: string) => ck.tipos.find((t) => t.codigo === codigo);
export const motivoCk = (ck: TfChecklist, codigo: string) => ck.motivos.find((m) => m.codigo === codigo);
export const itemDe = (g: TfGrupo[], id: string): TfOpcion | undefined => {
  for (const x of g) {
    const it = x.items.find((i) => i.id === id);
    if (it) return it;
  }
  return undefined;
};
export const selCount = (sel: TfSel | undefined) => Object.values(sel ?? {}).filter((n) => n > 0).length;
export const opcionesDe = (g: TfGrupo[]) => g.reduce((s, x) => s + x.items.length, 0);

/* ---------- Borrador en el dispositivo ---------- */

const PREFIJO = "dmc-acta-";
export const tfKey = (folio: string) => `${PREFIJO}${folio}`;

export function nuevoBorrador(v: TfVisita, ck: TfChecklist): TfDatos {
  const c = v.contacto;
  return {
    resp: {
      nombre: c?.nombre ?? "",
      rut: "",
      tel: telDigitos(c?.tel),
      mail: "",
      cargo: c?.cargo && ck.cargos.includes(c.cargo) ? c.cargo : "",
    },
    mot: v.motivos.map((m) => ({ codigo: m.codigo, name: m.name, agendado: true, tr: [] })),
    det: "",
    probs: [],
    prev: {},
    com: { items: [], texto: "", fotos: [], videos: [...v.videos.interno] },
    fotos: [],
    videos: [...v.videos.trabajo],
    firma: null,
    done: {},
  };
}

/**
 * Guarda lo que va escrito, sección por sección. Las fotos y la firma no: son
 * pesadas y se vuelven a hacer (los videos ya están en el servidor).
 */
export function guardarLocal(folio: string, uid: number | null, d: TfDatos): void {
  try {
    // Sin las imágenes; los videos ya están en el servidor y vuelven con la visita.
    const { fotos, videos, com, firma, ...resto } = d;
    void fotos;
    void videos;
    localStorage.setItem(
      tfKey(folio),
      JSON.stringify({ uid, ...resto, com: { ...com, fotos: [], videos: [] }, firmaHecha: Boolean(firma) })
    );
  } catch {
    /* sin almacenamiento: sigue en memoria */
  }
}

/** Lo guardado en este dispositivo para el folio, si es de esta cuenta. */
export function leerLocal(folio: string, uid: number | null): Partial<TfDatos> | null {
  try {
    const raw = localStorage.getItem(tfKey(folio));
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<TfDatos> & { uid?: number | null };
    if (s.uid !== undefined && s.uid !== uid) return null;
    return s;
  } catch {
    return null;
  }
}

export function borrarLocal(folio: string): void {
  try {
    localStorage.removeItem(tfKey(folio));
  } catch {
    /* nada */
  }
}

/** Al cerrar sesión: no quedan actas a medias de esta cuenta en el equipo. */
export function borrarBorradoresActa(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIJO)) localStorage.removeItem(k);
    }
  } catch {
    /* nada */
  }
}

/** Une lo guardado con un borrador nuevo (tfLoad): las fotos y la firma se rehacen. */
export function restaurar(base: TfDatos, s: Partial<TfDatos>): TfDatos {
  return {
    ...base,
    ...s,
    resp: { ...base.resp, ...(s.resp ?? {}) },
    com: { ...base.com, ...(s.com ?? {}), fotos: [], videos: base.com.videos },
    fotos: [],
    videos: base.videos,
    firma: null,
    done: { ...(s.done ?? {}), s5: false, s6: false },
  };
}

/* ---------- Estado de cada sección ---------- */

export function pendientesPrev(v: TfVisita, d: TfDatos) {
  return v.prev.filter((p) => !d.prev[String(p.id)]).length;
}

export function estadoSeccion(k: TfClave, d: TfDatos, ck: TfChecklist, v: TfVisita, modo: Modo): [string, string] {
  if (k === "s1") return d.done.s1 ? ["Guardada", "ok"] : ["Pendiente", ""];
  if (k === "s2") {
    const n = d.mot.reduce((s, m) => s + m.tr.length, 0);
    return d.done.s2 ? [plural(n, "trabajo", "trabajos"), "ok"] : ["Pendiente", ""];
  }
  if (k === "s3") {
    const pend = pendientesPrev(v, d);
    if (pend) return [`Responde ${pend}`, "warn"];
    return d.done.s3
      ? [d.probs.length ? plural(d.probs.length, "problema", "problemas") : "Sin problemas", "ok"]
      : [req(ck, "p3") ? "Pendiente" : "Opcional", ""];
  }
  if (k === "s4")
    return d.done.s4
      ? [d.com.items.length || d.com.texto.trim() ? "Con comentario" : "Sin comentario", "ok"]
      : [req(ck, "p4") ? "Pendiente" : "Opcional", ""];
  if (k === "s5")
    return d.done.s5
      ? [`${plural(d.fotos.length, "foto", "fotos")} · ${plural(d.videos.length, "video", "videos")}`, "ok"]
      : [req(ck, "p5") ? "Al final" : "Opcional", d.s5skip ? "warn" : ""];
  return d.done.s6 ? [modo === "corregir" && d.firma?.original ? "Se conserva" : "Firmada", "ok"] : ["Pendiente", ""];
}

/** Lo que falta para poder revisar el acta (tfPending). */
export function pendientes(d: TfDatos, ck: TfChecklist, v: TfVisita): string[] {
  const p = TF_SECS.filter(([k, , r]) => req(ck, r) && !d.done[k]).map(([, t]) => t);
  if (pendientesPrev(v, d)) p.push("responder los problemas que venías a resolver");
  return p;
}

/* ---------- Validaciones por sección (tfCheck) ---------- */

export type Errores = Partial<Record<"nombre" | "rut" | "tel" | "mail" | "s2" | "s3" | "s4" | "why", string>>;

export function revisar(k: TfClave, d: TfDatos, ck: TfChecklist, v: TfVisita): { d: TfDatos; e: Errores } {
  const e: Errores = {};
  let nd = d;
  if (k === "s1") {
    const r = { ...d.resp, nombre: d.resp.nombre.trim(), mail: d.resp.mail.trim() };
    if (r.nombre.length < 3) e.nombre = "Escribe el nombre y apellido de quien recibe.";
    if (!r.rut.trim()) e.rut = "Escribe el RUT.";
    else if (!rutValido(r.rut)) e.rut = "El RUT no es válido. Revisa el dígito verificador.";
    else r.rut = rutFormat(r.rut);
    const t = r.tel.replace(/\D/g, "");
    r.tel = t;
    if (t && !/^\d{9}$/.test(t)) e.tel = "Escribe los 9 dígitos que van después de +56.";
    if (r.mail && !emailOk(r.mail)) e.mail = "El correo no tiene un formato válido.";
    nd = { ...d, resp: r };
  }
  if (k === "s2") {
    const sin = d.mot.filter((m) => !m.tr.length);
    if (sin.length)
      e.s2 = `Agrega al menos un trabajo en ${sin.map((m) => `«${m.name}»`).join(" y ")}${sin.length === 1 && d.mot.length > 1 ? ", o quita ese motivo" : ""}.`;
  }
  if (k === "s3") {
    const p = pendientesPrev(v, d);
    if (p) e.s3 = `Responde si ${p === 1 ? "quedó resuelto el problema" : `quedaron resueltos los ${p} problemas`} que venías a resolver.`;
  }
  // El servidor exige comentario o un ítem cuando Checklist marca la sección como obligatoria.
  if (k === "s4" && req(ck, "p4") && !d.com.items.length && !d.com.texto.trim()) {
    e.s4 = "Escribe un comentario interno o marca al menos un ítem.";
  }
  return { d: nd, e };
}
