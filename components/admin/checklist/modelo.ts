// El modelo del Checklist, igual al de la demo (panel-operacion.html › CHECKLIST: ckBuild, CK,
// ckSaved, CK_TABS, CK_REQ, ckSearch, ckValidate): las 8 listas en un solo objeto, con ids
// locales. Las entradas que ya están en la base llevan además su id (`dbId`) y su código, que
// nace al guardar y ya no cambia.

import type { BorradorChecklist } from "@/lib/contratos/checklist";
import type { DatosChecklist } from "@/lib/contratos/checklist-panel";
import type { SeccionesObligatorias } from "@/lib/contratos/secciones-acta";
import { ESTADO_PROBLEMA_AGENDADO, ESTADO_PROBLEMA_CIERRE, ESTADO_PROBLEMA_INICIAL } from "@/lib/ui/estado";
import { normalizar } from "@/lib/ui/normalizar";
import { plural } from "@/lib/ui/plural";

export interface CkItem {
  id: string;
  dbId: number | null;
  n: string;
  /** true = Cantidad (− 0 +); false = Marcar. */
  q: boolean;
}
export interface CkGrupo {
  id: string;
  name: string;
  items: CkItem[];
}
export interface CkSec {
  id: string;
  name: string;
}
export interface CkEnt {
  id: string;
  dbId: number | null;
  name: string;
  /** Vacío = todavía no se guarda: «Código al guardar». */
  code: string;
}
export interface CkMot extends CkEnt {
  sec: string;
  /** Sus trabajos (ids locales), en el orden en que el técnico los ve. */
  tr: string[];
}
export interface CkTrab extends CkEnt {
  sec: string;
  g: CkGrupo[];
}
export interface CkTipo extends CkEnt {
  cat: string;
  g: CkGrupo[];
}
export interface CkEst extends CkEnt {
  /** 1 = Abierto (siempre primero), 2 = Resuelto (siempre último). */
  fix?: 1 | 2;
  /** Agendado: lo pone la app al agendar; se renombra y se mueve, pero no se borra. */
  app?: boolean;
}
export interface CK {
  req: SeccionesObligatorias;
  secM: CkSec[];
  mot: CkMot[];
  secT: CkSec[];
  trab: CkTrab[];
  catP: CkSec[];
  tipo: CkTipo[];
  com: CkEnt[];
  ges: CkEnt[];
  est: CkEst[];
  car: CkEnt[];
}
export type ListaK = Exclude<keyof CK, "req">;
export type TabK = "req" | "mot" | "tipo" | "trab" | "com" | "ges" | "est" | "car";
export type SimpleK = "com" | "ges" | "est" | "car";

let n = 0;
export const ckId = (p: string) => p + (++n).toString(36);

export const CK_TABS: { k: TabK; t: string; keys: (keyof CK)[]; h: string; d: string }[] = [
  { k: "req", t: "Secciones del acta", keys: ["req"], h: "Secciones obligatorias del acta", d: "Sin estas, el técnico no puede cerrar la visita. Vale para las actas que se cierren desde ahora." },
  { k: "mot", t: "Motivos y trabajos", keys: ["secM", "mot"], h: "Motivos y sus trabajos", d: "Con qué se agenda la visita y qué registra el técnico en cada motivo." },
  { k: "tipo", t: "Tipos de problema", keys: ["catP", "tipo"], h: "Tipos de problema", d: "Lo que elige el técnico al levantar un problema." },
  { k: "trab", t: "Todos los trabajos", keys: ["secT", "trab"], h: "Todos los trabajos", d: "Cada trabajo con los motivos donde aparece." },
  { k: "com", t: "Comentario interno", keys: ["com"], h: "Comentario interno", d: "No sale en el PDF ni en el correo al cliente." },
  { k: "ges", t: "Gestión de problemas", keys: ["ges"], h: "Gestión de problemas", d: "Solo se ven en Problemas. El técnico y el cliente no los ven." },
  { k: "est", t: "Estados del problema", keys: ["est"], h: "Estados del problema", d: "«Abierto» y «Resuelto» se pueden renombrar, pero no quitar." },
  { k: "car", t: "Cargos del responsable", keys: ["car"], h: "Cargos del responsable", d: "Sale en el acta y en el PDF, junto al nombre de quien firma." },
];

/** Las 6 secciones del acta: nombre, qué pide y su clave si se puede apagar (0 = siempre obligatoria). */
export const CK_REQ: [string, string, keyof SeccionesObligatorias | 0][] = [
  ["Responsable de tienda", "Quién recibe al técnico.", 0],
  ["Motivo y trabajo realizado", "Lo que se hizo bajo cada motivo.", 0],
  ["Problemas detectados", "Las fallas que encontró.", "problemas"],
  ["Comentario interno", "Notas solo para coordinación.", "interno"],
  ["Fotos y video del trabajo", "Para cerrar: al menos una foto y un video del trabajo.", "fotos"],
  ["Firma de la tienda", "Quien recibe firma el acta.", 0],
];
export const CK_GES_SUG = ["Cotizar", "Pedir el repuesto", "Esperar la aprobación del cliente", "Coordinar la visita"];
export const ckLbl: Record<ListaK, string> = {
  mot: "motivo", trab: "trabajo", tipo: "tipo", com: "ítem", ges: "paso", est: "estado", car: "cargo",
  secM: "sección", secT: "sección", catP: "categoría",
};

export const normV = (s: string | null | undefined) => normalizar(s);
export const ckJ = (o: unknown) => JSON.stringify(o);
export const ckClone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
export const reqOn = (ck: CK, key: keyof SeccionesObligatorias | 0) => !key || ck.req[key];
export const reqCount = (ck: CK) => CK_REQ.filter(([, , key]) => reqOn(ck, key)).length;
export const ckDirtyTabs = (ck: CK, saved: CK) => CK_TABS.filter((t) => t.keys.some((k) => ckJ(ck[k]) !== ckJ(saved[k])));
export const ckCount = (s: CK) => s.mot.length + s.trab.length + s.tipo.length + s.com.length + s.ges.length + s.est.length + s.car.length;
export const ckMotOf = (ck: CK, tid: string) => ck.mot.filter((m) => m.tr.includes(tid));
export const ckSubN = (e: { g: CkGrupo[] }) => e.g.reduce((s, g) => s + g.items.length, 0);
export const ckEnt = (ck: CK, id: string): CkTrab | CkTipo | undefined => ck.trab.find((x) => x.id === id) ?? ck.tipo.find((x) => x.id === id);
export const ckDeep = (g: CkGrupo[]): CkGrupo[] =>
  g.map((x) => ({ id: ckId("g"), name: x.name, items: x.items.map((i) => ({ id: ckId("i"), dbId: null, n: i.n, q: i.q })) }));

export function ckFind(ck: CK, id: string): { k: ListaK; e: CkEnt | CkSec; arr: (CkEnt | CkSec)[] } | null {
  for (const k of ["secM", "mot", "secT", "trab", "catP", "tipo", "com", "ges", "est", "car"] as ListaK[]) {
    const arr = ck[k] as (CkEnt | CkSec)[];
    const e = arr.find((x) => x.id === id);
    if (e) return { k, e, arr };
  }
  return null;
}

// ── Desde lo que manda el servidor ──────────────────────────────────────────

/**
 * Arma el CK desde la base. `previo` (el CK de la pantalla) presta sus ids locales a lo que
 * calza por nombre, para que tras guardar sigan abiertas las mismas filas.
 */
export function ckDesdeDatos(d: DatosChecklist, previo?: CK): CK {
  // La primera vez se arma igual en el servidor y en el navegador: los ids tienen que calzar al hidratar.
  if (!previo) n = 0;
  const idDe = (lista: { id: string; name: string }[] | undefined, nombre: string, p: string) =>
    lista?.find((x) => normV(x.name) === normV(nombre))?.id ?? ckId(p);
  const secs = (l: { nombre: string }[], prev: CkSec[] | undefined, p: string): CkSec[] =>
    l.map((s) => ({ id: idDe(prev, s.nombre, p), name: s.nombre }));
  const secM = secs(d.seccionesMotivo, previo?.secM, "x");
  const secT = secs(d.seccionesTrabajo, previo?.secT, "x");
  const catP = secs(d.seccionesProblema, previo?.catP, "x");
  const secDe = (l: CkSec[], nombre: string | null | undefined) => (nombre ? (l.find((s) => normV(s.name) === normV(nombre))?.id ?? "") : "");

  const grupos = (
    rotulo: string | null,
    items: { id: number; etiqueta: string; permiteCantidad: boolean; grupo?: string | null }[],
    prev: CkGrupo[] | undefined
  ): CkGrupo[] => {
    const out: CkGrupo[] = [];
    const usados = new Set<string>();
    const idDeGrupo = (nombre: string, primero: boolean) => {
      const p = primero ? prev?.[0] : prev?.slice(1).find((x) => normV(x.name) === normV(nombre));
      const id = p && !usados.has(p.id) ? p.id : ckId("g");
      usados.add(id);
      return id;
    };
    if (rotulo?.trim() || items.some((i) => !i.grupo?.trim())) out.push({ id: idDeGrupo(rotulo ?? "", true), name: rotulo ?? "", items: [] });
    for (const i of items) {
      let g = out[0];
      if (i.grupo?.trim()) {
        const nombre = i.grupo.trim();
        g = out.slice(1).find((x) => normV(x.name) === normV(nombre)) ?? { id: idDeGrupo(nombre, false), name: nombre, items: [] };
        if (!out.includes(g)) out.push(g);
      }
      const pi = prev?.flatMap((x) => x.items).find((x) => normV(x.n) === normV(i.etiqueta));
      g.items.push({ id: pi?.id ?? ckId("i"), dbId: i.id, n: i.etiqueta, q: i.permiteCantidad });
    }
    return out;
  };

  const trab: CkTrab[] = d.trabajos.map((t) => {
    const p = previo?.trab.find((x) => normV(x.name) === normV(t.nombre));
    return { id: p?.id ?? ckId("t"), dbId: t.id, name: t.nombre, code: t.codigo, sec: secDe(secT, t.seccion), g: grupos(t.grupoLabel, t.subtrabajos, p?.g) };
  });
  const porCodigo = new Map(d.trabajos.map((t, i) => [t.codigo, trab[i].id]));
  const mot: CkMot[] = d.motivos.map((m) => {
    const tr = d.trabajos
      .filter((t) => t.motivosCodigos.includes(m.codigo))
      .sort((a, b) => (a.ordenEnMotivo[m.codigo] ?? 0) - (b.ordenEnMotivo[m.codigo] ?? 0))
      .map((t) => porCodigo.get(t.codigo)!)
      .filter(Boolean);
    return { id: idDe(previo?.mot, m.nombre, "m"), dbId: m.id, name: m.nombre, code: m.codigo, sec: secDe(secM, m.seccion), tr };
  });
  const tipo: CkTipo[] = d.tipos.map((t) => {
    const p = previo?.tipo.find((x) => normV(x.name) === normV(t.nombre));
    return { id: p?.id ?? ckId("p"), dbId: t.id, name: t.nombre, code: t.codigo, cat: secDe(catP, t.seccion), g: grupos(t.grupoLabel, t.opciones, p?.g) };
  });
  const simple = (l: { id: number | null; codigo: string; nombre: string }[], prev: CkEnt[] | undefined, p: string): CkEnt[] =>
    l.map((x) => ({ id: idDe(prev, x.nombre, p), dbId: x.id, name: x.nombre, code: x.codigo }));
  const est: CkEst[] = simple(d.estados, previo?.est, "e").map((e) => ({
    ...e,
    ...(e.code === ESTADO_PROBLEMA_INICIAL ? { fix: 1 as const } : e.code === ESTADO_PROBLEMA_CIERRE ? { fix: 2 as const } : {}),
    ...(e.code === ESTADO_PROBLEMA_AGENDADO ? { app: true } : {}),
  }));
  return {
    req: { ...d.secciones },
    secM,
    mot,
    secT,
    trab,
    catP,
    tipo,
    com: simple(d.internos, previo?.com, "s"),
    ges: simple(d.gestion, previo?.ges, "s"),
    est: ordenarEstados(est),
    car: simple(d.cargos, previo?.car, "s"),
  };
}

/** Abierto siempre primero y Resuelto siempre último. */
export function ordenarEstados(est: CkEst[]): CkEst[] {
  const a = est.find((x) => x.fix === 1);
  const z = est.find((x) => x.fix === 2);
  return [...(a ? [a] : []), ...est.filter((x) => !x.fix), ...(z ? [z] : [])];
}

/**
 * La plantilla fijada, como borrador del CK: lo que calza por nombre con lo guardado
 * (`actual`) conserva su id y su código (no se crea de nuevo).
 */
export function ckDesdePlantilla(
  b: BorradorChecklist & { seccionesObligatorias?: SeccionesObligatorias },
  actual: CK
): CK {
  const cerca = <T extends { name: string }>(l: T[], nombre: string) => l.find((x) => normV(x.name) === normV(nombre));
  const secs = (nombres: string[] | undefined, prev: CkSec[]) =>
    nombres ? nombres.map((nm) => ({ id: cerca(prev, nm)?.id ?? ckId("x"), name: nm })) : ckClone(prev);
  const secM = secs(b.seccionesMotivo, actual.secM);
  const secT = secs(b.seccionesTrabajo, actual.secT);
  const catP = secs(b.seccionesProblema, actual.catP);
  const secDe = (l: CkSec[], nombre: string | null | undefined) => (nombre ? (cerca(l, nombre)?.id ?? "") : "");
  const grupos = (
    rotulo: string | null,
    items: { etiqueta: string; permiteCantidad: boolean; grupo?: string | null }[],
    prev: CkGrupo[] | undefined
  ): CkGrupo[] => {
    // Lo que calza con la pantalla conserva su id: si la plantilla es igual a lo guardado, no queda nada por guardar.
    const out: CkGrupo[] = [];
    const usados = new Set<string>();
    const grupo = (nombre: string, primero: boolean): CkGrupo => {
      const pg = primero ? prev?.[0] : prev?.slice(1).find((x) => normV(x.name) === normV(nombre));
      const id = pg && !usados.has(pg.id) ? pg.id : ckId("g");
      usados.add(id);
      return { id, name: nombre, items: [] };
    };
    if (rotulo?.trim() || items.some((i) => !i.grupo?.trim())) out.push(grupo(rotulo ?? "", true));
    for (const i of items) {
      let g = out[0];
      if (i.grupo?.trim()) {
        const nombre = i.grupo.trim();
        g = out.slice(1).find((x) => normV(x.name) === normV(nombre)) ?? grupo(nombre, false);
        if (!out.includes(g)) out.push(g);
      }
      const pi = prev?.flatMap((x) => x.items).find((x) => normV(x.n) === normV(i.etiqueta));
      g.items.push({ id: pi?.id ?? ckId("i"), dbId: pi?.dbId ?? null, n: i.etiqueta, q: i.permiteCantidad });
    }
    return out;
  };
  const trab: CkTrab[] = b.trabajos.map((t) => {
    const p = cerca(actual.trab, t.nombre);
    return { id: p?.id ?? ckId("t"), dbId: p?.dbId ?? null, name: t.nombre, code: p?.code ?? "", sec: secDe(secT, t.seccion), g: grupos(t.grupoLabel, t.subtrabajos, p?.g) };
  });
  const mot: CkMot[] = b.motivos.map((m) => {
    const p = cerca(actual.mot, m.nombre);
    const tr = (m.trabajos ?? []).map((nm) => cerca(trab, nm)?.id).filter((x): x is string => Boolean(x));
    return { id: p?.id ?? ckId("m"), dbId: p?.dbId ?? null, name: m.nombre, code: p?.code ?? "", sec: secDe(secM, m.seccion), tr };
  });
  const tipo: CkTipo[] = b.problemas.map((t) => {
    const p = cerca(actual.tipo, t.nombre);
    return { id: p?.id ?? ckId("p"), dbId: p?.dbId ?? null, name: t.nombre, code: p?.code ?? "", cat: secDe(catP, t.seccion), g: grupos(t.grupoLabel, t.opciones, p?.g) };
  });
  const simple = (l: { nombre: string }[] | undefined, prev: CkEnt[], p: string): CkEnt[] =>
    l ? l.map((x) => { const e = cerca(prev, x.nombre); return { id: e?.id ?? ckId(p), dbId: e?.dbId ?? null, name: x.nombre, code: e?.code ?? "" }; }) : ckClone(prev);
  let est: CkEst[];
  if (b.estadosProblema) {
    est = b.estadosProblema.map((x) => { const e = cerca(actual.est, x.nombre); return e ? { ...ckClone(e) } : { id: ckId("e"), dbId: null, name: x.nombre, code: "" }; });
    // Abierto, Agendado y Resuelto no se quitan: si la plantilla no los trae, se quedan.
    for (const fijo of actual.est.filter((e) => e.fix || e.app)) if (!est.some((e) => e.id === fijo.id)) est.push(ckClone(fijo));
    est = ordenarEstados(est);
  } else est = ckClone(actual.est);
  return {
    req: b.seccionesObligatorias ? { ...b.seccionesObligatorias } : { ...actual.req },
    secM, mot, secT, trab, catP, tipo,
    com: simple(b.internos, actual.com, "s"),
    ges: simple(b.gestionProblemas, actual.ges, "s"),
    est,
    car: simple(b.cargos, actual.car, "s"),
  };
}

/** Lo que el CK dice, sin ids: para saber si la pantalla ya es igual a la plantilla. */
export function ckFirma(ck: CK): string {
  const nm = (s: string) => normV(s);
  const sec = (l: CkSec[], id: string) => nm(l.find((x) => x.id === id)?.name ?? "");
  const g = (gs: CkGrupo[]) => gs.map((x) => [nm(x.name), x.items.map((i) => [nm(i.n), i.q])]);
  return ckJ({
    req: ck.req,
    secM: ck.secM.map((s) => nm(s.name)),
    mot: ck.mot.map((m) => [nm(m.name), sec(ck.secM, m.sec), m.tr.map((t) => nm(ck.trab.find((x) => x.id === t)?.name ?? ""))]),
    secT: ck.secT.map((s) => nm(s.name)),
    trab: ck.trab.map((t) => [nm(t.name), sec(ck.secT, t.sec), g(t.g)]),
    catP: ck.catP.map((s) => nm(s.name)),
    tipo: ck.tipo.map((t) => [nm(t.name), sec(ck.catP, t.cat), g(t.g)]),
    com: ck.com.map((x) => nm(x.name)),
    ges: ck.ges.map((x) => nm(x.name)),
    est: ck.est.map((x) => nm(x.name)),
    car: ck.car.map((x) => nm(x.name)),
  });
}

// ── Hacia el servidor ───────────────────────────────────────────────────────

/** El borrador que guarda PUT /api/checklist. «Gestión de pendientes» no viaja: no se toca. */
export function ckBorrador(ck: CK): BorradorChecklist {
  const secN = (l: CkSec[], id: string) => l.find((s) => s.id === id)?.name.trim() || null;
  const hijos = (gs: CkGrupo[]) =>
    gs.flatMap((g, gi) =>
      g.items
        .filter((i) => i.n.trim())
        .map((i) => ({ id: i.dbId, etiqueta: i.n.trim(), permiteCantidad: i.q, grupo: gi === 0 ? null : g.name.trim() || null }))
    );
  const simple = (l: CkEnt[]) => l.map((x) => ({ id: x.dbId, nombre: x.name.trim() }));
  return {
    seccionesMotivo: ck.secM.map((s) => s.name.trim()),
    seccionesTrabajo: ck.secT.map((s) => s.name.trim()),
    seccionesProblema: ck.catP.map((s) => s.name.trim()),
    motivos: ck.mot.map((m) => ({
      id: m.dbId,
      nombre: m.name.trim(),
      seccion: secN(ck.secM, m.sec),
      trabajos: m.tr.map((t) => ck.trab.find((x) => x.id === t)?.name.trim() ?? "").filter(Boolean),
    })),
    trabajos: ck.trab.map((t) => ({ id: t.dbId, nombre: t.name.trim(), grupoLabel: t.g[0]?.name.trim() || null, seccion: secN(ck.secT, t.sec), subtrabajos: hijos(t.g) })),
    problemas: ck.tipo.map((t) => ({ id: t.dbId, nombre: t.name.trim(), grupoLabel: t.g[0]?.name.trim() || null, seccion: secN(ck.catP, t.cat), opciones: hijos(t.g) })),
    internos: simple(ck.com),
    gestionProblemas: simple(ck.ges),
    estadosProblema: simple(ck.est),
    cargos: simple(ck.car),
  };
}

// ── Búsqueda en todas las listas (ckSearch) ─────────────────────────────────

export interface CkHit {
  tab: TabK;
  id: string;
  label: string;
  ctx: string;
  open?: string;
}
export function ckSearch(ck: CK, q: string): CkHit[] {
  const nq = normV(q);
  const out: CkHit[] = [];
  const hit = (s: string) => normV(s).includes(nq);
  const push = (tab: TabK, id: string, label: string, ctx: string, open?: string) => out.push({ tab, id, label, ctx, open });
  ck.secM.forEach((s) => hit(s.name) && push("mot", s.id, s.name, "Sección de motivos"));
  ck.mot.forEach((m) => hit(m.name) && push("mot", m.id, m.name, `Motivo, ${plural(m.tr.length, "trabajo", "trabajos")}`));
  ck.secT.forEach((s) => hit(s.name) && push("trab", s.id, s.name, "Sección de trabajos"));
  ck.trab.forEach((t) => {
    if (hit(t.name)) push("trab", t.id, t.name, `Trabajo, en ${plural(ckMotOf(ck, t.id).length, "motivo", "motivos")}`);
    t.g.forEach((g) => g.items.forEach((it) => hit(it.n) && push("trab", it.id, it.n, `Subtrabajo de ${t.name}${g.name ? `, ${g.name}` : ""}`, t.id)));
  });
  ck.catP.forEach((s) => hit(s.name) && push("tipo", s.id, s.name, "Categoría de problemas"));
  ck.tipo.forEach((p) => {
    if (hit(p.name)) push("tipo", p.id, p.name, "Tipo de problema");
    p.g.forEach((g) => g.items.forEach((it) => hit(it.n) && push("tipo", it.id, it.n, `Subdetalle de ${p.name}`, p.id)));
  });
  (["com", "ges", "est", "car"] as SimpleK[]).forEach((k) =>
    ck[k].forEach((e) => hit(e.name) && push(k, e.id, e.name, CK_TABS.find((t) => t.k === k)!.h))
  );
  return out;
}

// ── Validación (ckValidate) ─────────────────────────────────────────────────

export interface CkErr {
  tab: TabK;
  id: string;
  m: string;
  open?: string;
}
export function ckValidate(ck: CK): { errs: CkErr[]; bad: Set<string> } {
  const errs: CkErr[] = [];
  const bad = new Set<string>();
  const tabT = (tab: TabK) => CK_TABS.find((t) => t.k === tab)!.t;
  const check = (k: ListaK, tab: TabK, label: string) => {
    const seen = new Set<string>();
    (ck[k] as (CkEnt | CkSec)[]).forEach((e) => {
      const nn = normV(e.name);
      if (!nn) {
        errs.push({ tab, id: e.id, m: `Hay ${label} sin nombre` });
        bad.add(e.id);
        return;
      }
      if (seen.has(nn)) {
        errs.push({ tab, id: e.id, m: `«${e.name.trim()}» está repetido en ${tabT(tab)}` });
        bad.add(e.id);
      }
      seen.add(nn);
    });
  };
  check("secM", "mot", "una sección");
  check("mot", "mot", "un motivo");
  check("catP", "tipo", "una categoría");
  check("tipo", "tipo", "un tipo");
  check("secT", "trab", "una sección");
  check("trab", "trab", "un trabajo");
  (["com", "ges", "est", "car"] as SimpleK[]).forEach((k) => check(k, k, "una entrada"));
  ([["trab", "trab"], ["tipo", "tipo"]] as const).forEach(([k, tab]) =>
    (ck[k] as (CkTrab | CkTipo)[]).forEach((e) => {
      const vistos = new Set<string>();
      const grupos = new Set<string>();
      e.g.forEach((g, gi) => {
        // El acta guarda la opción marcada por su nombre: no puede repetirse dentro del mismo trabajo o tipo.
        if (gi > 0 && g.items.length && !g.name.trim()) {
          errs.push({ tab, id: g.items[0].id, m: `En «${e.name.trim() || "Sin nombre"}» hay un grupo sin nombre`, open: e.id });
          bad.add(g.items[0].id);
        } else if (g.name.trim() && grupos.has(normV(g.name)) && g.items.length) {
          errs.push({ tab, id: g.items[0].id, m: `En «${e.name.trim()}» hay dos grupos llamados «${g.name.trim()}»`, open: e.id });
          bad.add(g.items[0].id);
        }
        if (g.name.trim()) grupos.add(normV(g.name));
        g.items.forEach((it) => {
          if (!it.n.trim()) {
            errs.push({ tab, id: it.id, m: "Hay una opción sin nombre", open: e.id });
            bad.add(it.id);
            return;
          }
          if (vistos.has(normV(it.n))) {
            errs.push({ tab, id: it.id, m: `«${it.n.trim()}» está repetido en «${e.name.trim()}»`, open: e.id });
            bad.add(it.id);
          }
          vistos.add(normV(it.n));
        });
      });
    })
  );
  return { errs, bad };
}

/** «25 nov 2026», para la tarjeta «Tu plantilla». */
export function fechaCorta(iso: string): string {
  // Sin pasar por Date: el servidor y el navegador pueden estar en otra zona horaria.
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
  return `${Number(m[3])} ${meses[Number(m[2]) - 1]} ${m[1]}`;
}
