import "server-only";

// Las visitas del técnico en la forma que pintan sus pantallas (panel-operacion.html
// › #tp, #tpDet y el formulario del acta). Todo lo que la demo calcula en el
// navegador (tpTitle, tpDir, tpDur, el contacto, «pedida por») queda resuelto acá.

import type { Sesion } from "@/lib/auth";
import { tiene } from "@/lib/permisos";
import { listarCargos, listarInternos, listarMotivos, listarProblemas, listarTrabajos } from "@/lib/data/catalogos";
import { leerSeccionesObligatorias } from "@/lib/data/secciones-acta";
import { listarPersonasLocal } from "@/lib/data/personas-local";
import { contactosPropiosDeSucursal } from "@/lib/data/contactos";
import { problemasPorResolver } from "@/lib/data/avisos-problema";
import { sugerenciasDelLocal } from "@/lib/ui/contactos";
import { diaDeVisita, ZONA } from "@/lib/ui/fecha";
import { ocultarRut } from "@/lib/ui/reservado";
import { log } from "@/lib/log";
import { consultaCon, num, sql, F_FECHA } from "@/lib/data/sql";
import { T } from "@/lib/db/esquema";
import type {
  TfChecklist,
  TfDatos,
  TfGrupo,
  TfSel,
  TfVideo,
  TfVisita,
  TpDetalle,
  TpEstado,
  TpVisita,
  TpYo,
} from "@/lib/contratos/tecnico";
import type {
  CatalogoMotivo,
  CatalogoProblema,
  CatalogoTrabajo,
  Tecnico,
  Visita,
  VisitaVideo,
} from "@/lib/types";

/* ---------- Fechas y horas ---------- */

/** 'AAAA-MM-DDTHH:MM:SS' → 'HH:MM'. */
const hm = (marca: string | null | undefined) => (marca ? marca.slice(11, 16) : null);
/** 'AAAA-MM-DD…' → 'DD/MM/AAAA' (slash de la demo). */
export const slash = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const RELOJ = new Intl.DateTimeFormat("sv-SE", {
  timeZone: ZONA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Una marca de la base (hora de Chile, sin zona) → milisegundos de la época. */
export function msDeMarcaChile(marca: string): number | null {
  const m = marca.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const comoUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  // Lo que marca el reloj de Chile en ese instante, leído como UTC: la diferencia es el desfase.
  const r = RELOJ.format(new Date(comoUtc)).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!r) return comoUtc;
  const enChile = Date.UTC(+r[1], +r[2] - 1, +r[3], +r[4], +r[5], +r[6]);
  return comoUtc - (enChile - comoUtc);
}

const minutosEntre = (a: string | null | undefined, b: string | null | undefined) => {
  if (!a || !b) return 0;
  const x = msDeMarcaChile(a), y = msDeMarcaChile(b);
  return x === null || y === null ? 0 : Math.max(0, Math.round((y - x) / 60000));
};

/** «1 h 5 min», «37 min» (tpDur). */
export const tpDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`);

const durVideo = (seg: number | null) => {
  const s = Math.max(0, Math.round(seg ?? 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const pesoVideo = (bytes: number | null) => {
  const b = bytes ?? 0;
  return b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`;
};

/* ---------- Nombres ---------- */

const nombreCorto = (t: Pick<Tecnico, "nombres" | "apellidoPaterno"> | undefined) =>
  t ? `${t.nombres} ${t.apellidoPaterno}`.trim() : "";

/** La dirección de la tienda: la del mall si está en uno (tpDir). */
function direccionDe(v: Visita): string {
  if (v.mall?.direccion) return [v.mall.direccion, v.mall.comuna].filter(Boolean).join(", ");
  const s = v.sucursal;
  const d = s ? [s.direccion, s.comuna].filter((x) => x && x.trim()).join(", ") : "";
  return d || "Sin dirección registrada";
}

/** «+56 9 6620 1188» a partir de lo guardado, o null. */
function telVisible(t: string | null | undefined): string | null {
  const d = String(t ?? "").replace(/\D/g, "");
  const local = d.length === 11 && d.startsWith("56") ? d.slice(2) : d;
  if (local.length === 9) return `+56 ${local[0]} ${local.slice(1, 5)} ${local.slice(5)}`;
  return t?.trim() || null;
}

function estadoTp(v: Visita): TpEstado {
  switch (v.estado) {
    case "EN_CURSO":
      return "en_curso";
    case "PENDIENTE":
      return "pendiente";
    case "COMPLETADA":
      return "completada";
    case "REAGENDADA":
      return "reagendada";
    case "CANCELADA":
    case "CANCELADA_ADMIN":
      return "cancelada";
    default:
      return "programada";
  }
}

/** «27/11/2026 a las 13:40». */
const plazo = (marca: string | null | undefined) => (marca ? `${slash(marca)} a las ${marca.slice(11, 16)}` : null);

/* ---------- Visitas ---------- */

export function tpYo(t: Tecnico): TpYo {
  return {
    nombre: nombreCorto(t),
    corto: t.nombres.trim().split(/\s+/)[0] ?? t.nombres,
    rut: t.rut,
    correo: t.email,
    telefono: telVisible(t.telefono),
    cargo: "Técnico en terreno",
  };
}

export function tpVisita(v: Visita, tecnicoId: number, hoy: string, permisos: string[]): TpVisita {
  const estado = estadoTp(v);
  const abierta = estado === "programada" || estado === "en_curso" || estado === "pendiente";
  const ej = v.ejecucion;
  const ultimoReag = [...(v.reagendamientos ?? [])].sort((a, b) => b.id - a.id)[0];
  const tomadaPorOtro = estado === "en_curso" && v.tomadaPorTecnicoId !== null && v.tomadaPorTecnicoId !== tecnicoId;
  const otroTecnico = v.tecnicoId === tecnicoId ? v.tecnicoAyudante?.nombreCompleto ?? null : nombreCorto(v.tecnico);
  return {
    id: v.id,
    folio: v.folio,
    sucursalId: v.sucursalId,
    fecha: abierta ? diaDeVisita({ ...v, estado: v.estado === "PENDIENTE" ? "PROGRAMADA" : v.estado }, hoy) : v.fechaProgramada,
    hora: v.horaProgramada ? v.horaProgramada.slice(0, 5) : null,
    estado,
    cliente: v.cliente?.nombreFantasia || v.cliente?.razonSocial || "Sin cliente",
    sucursal: v.sucursal?.nombre ?? "Sucursal",
    mall: v.mall?.nombre ?? null,
    direccion: direccionDe(v),
    motivos: v.motivosNombres.length ? v.motivosNombres : [v.motivo?.nombre ?? v.motivoCodigo],
    motivosCodigos: v.motivosCodigos.length ? v.motivosCodigos : [v.motivoCodigo],
    tecnico: nombreCorto(v.tecnico),
    ayudante: v.tecnicoAyudante ? nombreAyudante(v) : null,
    soyAyudante: v.tecnicoAyudanteId === tecnicoId,
    tomadaPor: tomadaPorOtro ? otroTecnico : null,
    inicio: estado === "en_curso" || estado === "completada" ? hm(ej?.horaInicio) : null,
    inicioMs: estado === "en_curso" && ej?.horaInicio ? msDeMarcaChile(ej.horaInicio) : null,
    fin: estado === "completada" ? hm(ej?.horaTermino) : null,
    trabajos: v.trabajos?.length ?? 0,
    fotos: (v.fotos ?? []).filter((f) => !f.interno).length,
    problemasAbiertos: (v.problemas ?? []).filter((p) => p.estado !== "RESUELTO").length,
    necesita: v.trabajoSolicitado ?? "",
    contacto: v.responsableNombre
      ? { nombre: v.responsableNombre, cargo: v.responsableCargo ?? null, tel: telVisible(v.responsableTelefono) }
      : null,
    telLocal: telVisible(v.sucursal?.telefono),
    solicitadoPor: v.creadaEnTerreno
      ? `${v.creadaPor?.email ?? v.creadaPor?.nombre ?? "El técnico"} (desde terreno)`
      : "Coordinación",
    noRealizada: estado === "pendiente" ? { hora: hm(v.estadoDesde) ?? "", motivo: v.motivoPendiente ?? "" } : null,
    cancelMotivo:
      estado === "cancelada" ? v.motivoPendiente || (v.estado === "CANCELADA_ADMIN" ? "Coordinación la canceló." : null) : null,
    reagendada:
      estado === "reagendada"
        ? { fecha: ultimoReag?.fechaNueva ?? null, hora: ultimoReag?.horaNueva?.slice(0, 5) ?? null, motivo: ultimoReag?.motivo ?? v.motivoPendiente ?? "" }
        : null,
    corregible:
      estado === "completada" &&
      v.cerradaPorTecnicoId === tecnicoId &&
      Boolean(ej?.editablePorTecnico) &&
      tiene(permisos, "celular.editarActa"),
    editHasta: plazo(ej?.editableHasta),
  };
}

function nombreAyudante(v: Visita): string {
  const n = v.tecnicoAyudante?.nombreCompleto ?? "";
  // «Alexis Abarzua Soto» → «Alexis Abarzua», como nombra la demo a los técnicos.
  return n.split(/\s+/).slice(0, 2).join(" ");
}

/* ---------- Acta cerrada (#tpDet) ---------- */

export function tpDetalle(v: Visita, cat: { motivos: CatalogoMotivo[]; trabajos: CatalogoTrabajo[]; problemas: CatalogoProblema[] }): TpDetalle {
  const ej = v.ejecucion;
  const nombreMotivo = (c: string | null) => cat.motivos.find((m) => m.codigo === c)?.nombre ?? v.motivosNombres[0] ?? c ?? "";
  const firma = v.firmas?.find((f) => f.rol === "TIENDA");
  const fotos = v.fotos ?? [];
  const videos = v.videos ?? [];
  const internos = v.internos ?? [];
  const fotosInt = fotos.filter((f) => f.interno).map((f) => f.archivoUrl);
  const videosInt = videos.filter((x) => x.interno).map((x) => x.archivoUrl);
  const hayInterno = internos.length || ej?.comentarioInterno?.trim() || fotosInt.length || videosInt.length;
  return {
    folio: v.folio,
    sucursal: v.sucursal?.nombre ?? "Sucursal",
    cliente: v.cliente?.nombreFantasia || "Sin cliente",
    direccion: direccionDe(v),
    motivos: ej?.motivosRealesCodigos?.length
      ? ej.motivosRealesCodigos.map((c) => nombreMotivo(c))
      : v.motivosNombres,
    fecha: v.fechaProgramada,
    inicio: hm(ej?.horaInicio),
    fin: hm(ej?.horaTermino),
    minutos: minutosEntre(ej?.horaInicio, ej?.horaTermino),
    necesita: v.trabajoSolicitado ?? "",
    ayudante: v.tecnicoAyudante ? nombreAyudante(v) : null,
    trabajos: (v.trabajos ?? []).map((t) => ({
      tipo: nombreMotivo(t.motivoCodigo),
      titulo: cat.trabajos.find((x) => x.codigo === t.trabajoCodigo)?.nombre ?? t.trabajoCodigo,
      items: t.subtrabajos.map((s) => ({ n: s.etiqueta, c: s.cantidad })),
    })),
    observacion: ej?.observaciones?.trim() || null,
    problemas: (v.problemas ?? []).map((p) => ({
      tipo: cat.problemas.find((x) => x.codigo === p.tipoCodigo)?.nombre ?? p.tipoCodigo,
      items: p.items.map((i) => ({ n: i.etiqueta, c: i.cantidad })),
      que: p.descripcion,
      resuelto: p.estado === "RESUELTO",
    })),
    fotos: fotos.filter((f) => !f.interno).map((f) => f.archivoUrl),
    videos: videos.filter((x) => !x.interno).map((x) => ({ url: x.archivoUrl, dur: durVideo(x.duracionSeg) })),
    interno: hayInterno
      ? { items: internos.map((i) => i.nombre), texto: ej?.comentarioInterno?.trim() || null, fotos: fotosInt, videos: videosInt }
      : null,
    firma: firma
      ? {
          nombre: firma.nombre,
          cargo: ej?.responsableCargo || "Responsable de tienda",
          rut: firma.rut ? ocultarRut(firma.rut) : "***",
          hora: firma.firmadoEn.slice(11, 16),
          img: firma.imagenUrl,
        }
      : null,
  };
}

/* ---------- Checklist del formulario ---------- */

function grupos<T extends { id: number; etiqueta: string; grupo?: string | null; orden: number; permiteCantidad: boolean; activo: boolean }>(
  items: T[],
  primero: string | null
): TfGrupo[] {
  const out: TfGrupo[] = [];
  for (const it of [...items].filter((x) => x.activo).sort((a, b) => a.orden - b.orden)) {
    const nombre = it.grupo?.trim() ? it.grupo.trim() : primero;
    let g = out.find((x) => x.name === nombre);
    if (!g) out.push((g = { name: nombre, items: [] }));
    g.items.push({ id: String(it.id), n: it.etiqueta, q: it.permiteCantidad });
  }
  return out;
}

export async function tfChecklist(permisos: string[]): Promise<TfChecklist> {
  const [motivos, trabajos, problemas, internos, cargos, req] = await Promise.all([
    listarMotivos(),
    listarTrabajos(),
    listarProblemas(),
    listarInternos(),
    listarCargos(),
    leerSeccionesObligatorias(),
  ]);
  const activos = trabajos.filter((t) => t.activo);
  const tiposActivos = problemas.filter((p) => p.activo).sort((a, b) => (a.seccionOrden ?? 999) - (b.seccionOrden ?? 999) || a.orden - b.orden);
  const categorias = [...new Set(tiposActivos.map((p) => p.seccion?.trim() || "Otros"))];
  return {
    motivos: motivos
      .filter((m) => m.activo)
      .map((m) => ({
        codigo: m.codigo,
        name: m.nombre,
        tr: activos
          .filter((t) => t.motivosCodigos.includes(m.codigo))
          .sort((a, b) => (a.ordenEnMotivo[m.codigo] ?? a.orden) - (b.ordenEnMotivo[m.codigo] ?? b.orden))
          .map((t) => t.codigo),
      })),
    trabajos: activos.map((t) => ({ codigo: t.codigo, name: t.nombre, g: grupos(t.subtrabajos, t.grupoLabel) })),
    categorias,
    tipos: tiposActivos.map((p) => ({
      codigo: p.codigo,
      name: p.nombre,
      cat: p.seccion?.trim() || "Otros",
      g: grupos(p.opciones, p.grupoLabel),
    })),
    internos: internos.filter((i) => i.activo).map((i) => ({ codigo: i.codigo, name: i.nombre })),
    cargos: cargos.filter((c) => c.activo).map((c) => c.nombre),
    req: { p3: req.problemas, p4: req.interno, p5: req.fotos },
    video: tiene(permisos, "celular.video"),
  };
}

/* ---------- La visita para el formulario ---------- */

function videoTf(x: VisitaVideo): TfVideo {
  return {
    id: x.id,
    url: x.archivoUrl,
    dur: durVideo(x.duracionSeg),
    w: x.ancho ?? "?",
    h: x.alto ?? "?",
    mb: pesoVideo(x.bytes),
    progreso: null,
    error: null,
  };
}

/** Las opciones del catálogo que calzan con lo guardado (por etiqueta). */
function selDe(g: TfGrupo[], guardados: { etiqueta: string; cantidad: number }[]): TfSel {
  const sel: TfSel = {};
  for (const s of guardados) {
    const op = g.flatMap((x) => x.items).find((i) => i.n === s.etiqueta);
    if (op) sel[op.id] = op.q ? Math.max(1, s.cantidad) : 1;
  }
  return sel;
}

export async function tfVisita(v: Visita, ck: TfChecklist, modo: "nuevo" | "corregir"): Promise<TfVisita> {
  const [personas, contactos, porResolver] = await Promise.all([
    listarPersonasLocal(v.sucursalId),
    contactosPropiosDeSucursal(v.sucursalId).catch((err) => {
      log.error("contactosPropiosDeSucursal", { err });
      return [];
    }),
    modo === "nuevo" ? problemasPorResolver(v.id) : Promise.resolve([]),
  ]);
  const sugeridas = sugerenciasDelLocal(personas, contactos, v.sucursalId);
  const lista: TfVisita["personas"] = [];
  if (v.responsableNombre) {
    lista.push({
      l: `${v.responsableNombre} · ${v.responsableCargo || "contacto de la tienda"}`,
      nombre: v.responsableNombre,
      cargo: v.responsableCargo ?? null,
      tel: v.responsableTelefono,
      rut: v.responsableRut,
      mail: null,
    });
  }
  for (const p of sugeridas) {
    if (lista.some((x) => x.nombre.toLowerCase() === p.nombre.toLowerCase())) continue;
    lista.push({
      l: p.origen === "CONTACTO" ? `${p.nombre} · ${p.cargo || "contacto de la tienda"}` : `${p.nombre} · firmó el ${slash(p.ultimaVez)}`,
      nombre: p.nombre,
      cargo: p.cargo,
      tel: p.telefono,
      rut: p.rut,
      mail: p.email,
    });
  }

  const ej = v.ejecucion;
  const videos = v.videos ?? [];
  let acta: TfVisita["acta"] = null;
  if (modo === "corregir" && ej) {
    const motivosActa = ej.motivosRealesCodigos.length ? ej.motivosRealesCodigos : v.motivosCodigos;
    const nombre = (c: string) => ck.motivos.find((m) => m.codigo === c)?.name ?? c;
    const firma = v.firmas?.find((f) => f.rol === "TIENDA");
    const foto = (f: NonNullable<Visita["fotos"]>[number]) => ({ id: f.id, url: f.archivoUrl, rot: 0, hora: hm(f.tomadaEn) ?? "" });
    const datos: TfDatos = {
      resp: {
        nombre: ej.responsableNombre ?? "",
        rut: ej.responsableRut ?? "",
        tel: String(ej.responsableTelefono ?? "").replace(/\D/g, "").replace(/^56(?=\d{9}$)/, ""),
        mail: ej.responsableEmail ?? "",
        cargo: ej.responsableCargo && ck.cargos.includes(ej.responsableCargo) ? ej.responsableCargo : "",
      },
      mot: motivosActa.map((c) => ({
        codigo: c,
        name: nombre(c),
        agendado: v.motivosCodigos.includes(c),
        tr: (v.trabajos ?? [])
          .filter((t) => (t.motivoCodigo ?? motivosActa[0]) === c)
          .map((t) => {
            const ent = ck.trabajos.find((x) => x.codigo === t.trabajoCodigo);
            return { codigo: t.trabajoCodigo, sel: ent ? selDe(ent.g, t.subtrabajos) : {} };
          }),
      })),
      det: ej.observaciones ?? "",
      probs: (v.problemas ?? []).map((p) => {
        const tipo = ck.tipos.find((x) => x.codigo === p.tipoCodigo);
        return { id: p.id, tipo: p.tipoCodigo, sel: tipo ? selDe(tipo.g, p.items) : {}, que: p.descripcion ?? "" };
      }),
      prev: {},
      com: {
        items: (v.internos ?? []).map((i) => i.codigo),
        texto: ej.comentarioInterno ?? "",
        fotos: (v.fotos ?? []).filter((f) => f.interno).map(foto),
        videos: videos.filter((x) => x.interno).map(videoTf),
      },
      fotos: (v.fotos ?? []).filter((f) => !f.interno).map(foto),
      videos: videos.filter((x) => !x.interno).map(videoTf),
      firma: firma ? { nombre: firma.nombre, rut: firma.rut ?? "", img: firma.imagenUrl, hora: firma.firmadoEn.slice(11, 16), original: true } : null,
      done: { s1: true, s2: true, s3: true, s4: true, s5: true, s6: true },
    };
    acta = { ...datos, ediciones: v.ediciones?.length ?? 0 };
  }

  return {
    id: v.id,
    folio: v.folio,
    sucursal: v.sucursal?.nombre ?? "Sucursal",
    cliente: v.cliente?.nombreFantasia || "Sin cliente",
    direccion: direccionDe(v),
    inicio: hm(ej?.horaInicio),
    motivos: v.motivosCodigos.map((c, i) => ({ codigo: c, name: v.motivosNombres[i] ?? c })),
    contacto: v.responsableNombre
      ? { nombre: v.responsableNombre, cargo: v.responsableCargo ?? null, tel: v.responsableTelefono }
      : null,
    personas: lista,
    prev: porResolver.map((p) => ({
      id: p.id,
      tipo: p.tipo,
      quien: p.levantadoPor ?? "coordinación",
      fecha: slash(p.creadoEn),
      que: p.descripcion ?? "",
    })),
    editHasta: plazo(ej?.editableHasta),
    acta,
    videos: {
      trabajo: modo === "nuevo" ? videos.filter((x) => !x.interno).map(videoTf) : [],
      interno: modo === "nuevo" ? videos.filter((x) => x.interno).map(videoTf) : [],
    },
  };
}

/** Para las pantallas del panel del técnico: sus datos y sus visitas. */
export function visitasTp(visitas: Visita[], sesion: Sesion, hoy: string): TpVisita[] {
  const tec = sesion.tecnico!;
  return visitas.map((v) => tpVisita(v, tec.id, hoy, sesion.permisos));
}

/* ---------- Última visita al local ---------- */

export interface TpUltima {
  folio: string;
  fecha: string;
  tecnico: string;
  motivos: string[];
  trabajos: string[];
  /** La hizo este técnico (titular o ayudante): puede abrir su acta. */
  propia: boolean;
}

/** La última visita completada a la tienda, anterior o del mismo día que esta. */
export async function ultimaVisitaLocal(v: Visita, tecnicoId: number): Promise<TpUltima | null> {
  const [u] = await consultaCon<{ id: number; folio: string; fecha: string; tecnico: string; propia: number }>(
    `SELECT TOP 1 x.id, x.folio, ${F_FECHA("x.fecha_programada")} AS fecha,
            CONCAT(t.nombres, N' ', t.apellido_paterno) AS tecnico,
            CASE WHEN x.tecnico_id = @tec OR x.tecnico_ayudante_id = @tec THEN 1 ELSE 0 END AS propia
       FROM ${T.visita} x
       JOIN ${T.tecnico} t ON t.id = x.tecnico_id
      WHERE x.sucursal_id = @suc AND x.id <> @id AND x.estado = 'COMPLETADA' AND x.activo = 1
        AND x.fecha_programada <= @fecha
      ORDER BY x.fecha_programada DESC, x.id DESC`,
    [
      ["suc", sql.BigInt, v.sucursalId],
      ["id", sql.BigInt, v.id],
      ["fecha", sql.Date, v.fechaProgramada],
      ["tec", sql.BigInt, tecnicoId],
    ]
  );
  if (!u) return null;
  const id = num(u.id);
  const [motivos, trabajos] = await Promise.all([
    consultaCon<{ nombre: string }>(
      `SELECT ISNULL(c.nombre, m.motivo_codigo) AS nombre
         FROM ${T.visita_motivo} m LEFT JOIN ${T.catalogo_motivo} c ON c.codigo = m.motivo_codigo
        WHERE m.visita_id = @id AND m.ambito = 'PLAN' ORDER BY m.orden`,
      [["id", sql.BigInt, id]]
    ),
    consultaCon<{ nombre: string }>(
      `SELECT ISNULL(c.nombre, w.trabajo_codigo) AS nombre
         FROM ${T.visita_trabajo} w LEFT JOIN ${T.catalogo_trabajo} c ON c.codigo = w.trabajo_codigo
        WHERE w.visita_id = @id ORDER BY w.orden, w.id`,
      [["id", sql.BigInt, id]]
    ),
  ]);
  return {
    folio: u.folio,
    fecha: u.fecha,
    tecnico: u.tecnico.trim(),
    motivos: motivos.map((m) => m.nombre),
    trabajos: trabajos.map((t) => t.nombre),
    propia: Boolean(u.propia),
  };
}
