"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionCon, sesionConAlguno } from "@/lib/auth";
import { registrarActividad } from "@/lib/data/actividad";
import {
  FilaDeLoteInvalida,
  crearLoteDeSucursales,
  historialDeSucursal,
  indicadoresDeSucursales,
  paginaDeSucursales,
  type IndicadoresSucursales,
  type PaginaHistorialSucursal,
  type PaginaSucursales,
} from "@/lib/data/sucursales-ficha";
import { AlcanceInexistente, getContacto, guardarContacto, quitarCargoDeContacto } from "@/lib/data/contactos";
import { getSucursal } from "@/lib/data/maestros";
import { log } from "@/lib/log";
import { idPositivo, texto, validar } from "@/lib/validacion/comun";
import { entradaSucursalesLote } from "@/lib/validacion/maestros";
import { ALCANCES, problemaDeCargos } from "@/lib/ui/contactos";
import { ESTADO_VISITA_LABEL } from "@/lib/ui/estado";
import { hoyISO } from "@/lib/ui/fecha";
import type { DatosSucursalLote } from "@/lib/data/maestros";
import type { EstadoVisita } from "@/lib/types";

// Sucursales (panel-operacion.html › renderSucursales, renderSucursal, #mSucMass y #mSCon):
// la lista filtrada y paginada en el servidor, el historial de la ficha, sus
// contactos y el alta masiva en una sola transacción.

const sino = z.union([z.literal(""), z.literal("si"), z.literal("no")]);

const entradaLista = z.object({
  q: texto(100),
  cliente: z.string().regex(/^\d*$/),
  mall: z.string().regex(/^(\d*|calle)$/),
  region: texto(80),
  comuna: texto(80),
  gar: sino,
  rem: sino,
  plan: sino,
  est: z.union([z.literal(""), z.literal("activa"), z.literal("inactiva")]),
  pagina: z.number().int().min(1).max(100_000),
});

export type FiltroLista = z.input<typeof entradaLista>;

/** Una página de la lista con sus indicadores (que no dependen del filtro). */
export async function listaSucursalesAction(
  filtro: FiltroLista
): Promise<{ ok: true; pagina: PaginaSucursales; indicadores: IndicadoresSucursales } | { ok: false; error: string }> {
  if (!(await sesionCon("sucursales.ver"))) return { ok: false, error: "No tienes permiso para ver sucursales." };
  const e = validar(entradaLista, filtro, "listaSucursales");
  if (!e.ok) return e;
  try {
    const hoy = hoyISO();
    const [pagina, indicadores] = await Promise.all([paginaDeSucursales(e.datos, hoy), indicadoresDeSucursales(hoy)]);
    return { ok: true, pagina, indicadores };
  } catch (err) {
    log.error("listaSucursales", { err });
    return { ok: false, error: "No se pudo cargar la lista." };
  }
}

const ESTADOS = Object.keys(ESTADO_VISITA_LABEL) as [EstadoVisita, ...EstadoVisita[]];

const entradaHistorial = z.object({
  sucursalId: idPositivo,
  q: texto(100),
  estado: z.union([z.enum(ESTADOS), z.literal("")]),
  anio: z.number().int().min(0).max(3000),
  pagina: z.number().int().min(1).max(100_000),
});

export async function historialSucursalAction(
  sucursalId: number,
  filtro: { q: string; estado: EstadoVisita | ""; anio: number; pagina: number }
): Promise<{ ok: true; pagina: PaginaHistorialSucursal } | { ok: false; error: string }> {
  if (!(await sesionCon("sucursales.ver")) || !(await sesionCon("visitas.ver"))) {
    return { ok: false, error: "No tienes permiso para ver las visitas." };
  }
  const e = validar(entradaHistorial, { sucursalId, ...filtro }, "historialSucursal");
  if (!e.ok) return e;
  try {
    return { ok: true, pagina: await historialDeSucursal(e.datos.sucursalId, e.datos) };
  } catch (err) {
    log.error("historialSucursal", { err });
    return { ok: false, error: "No se pudo cargar el historial." };
  }
}

const TEL = "Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789).";
const correoValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const telFmt = (d: string) => `${d[0]} ${d.slice(1, 5)} ${d.slice(5)}`;

const entradaContacto = z.object({
  sucursalId: idPositivo,
  nombre: texto(120),
  email: texto(160),
  telefono: z.string().regex(/^(\d{9})?$/, TEL),
  cargos: z
    .array(
      z.object({
        cargo: texto(80),
        alcanceTipo: z.enum(ALCANCES),
        alcanceId: idPositivo.nullable(),
        alcanceTexto: texto(80).nullable(),
      })
    )
    .min(1, "Agrega al menos un cargo.")
    .max(20),
});

export type ContactoSucursalCampo = "nombre" | "email" | "telefono" | "cargos";

/** #mSCon: una persona nueva con uno o varios cargos, cada uno con su alcance. */
export async function agregarContactoSucursalAction(
  datos: z.input<typeof entradaContacto>
): Promise<{ ok: boolean; error?: string; campo?: ContactoSucursalCampo }> {
  const sesion = await sesionConAlguno(["clientes.editar", "sucursales.editar"]);
  if (!sesion) return { ok: false, error: "No tienes permiso para editar contactos." };
  const e = validar(entradaContacto, datos, "agregarContactoSucursal");
  if (!e.ok) return { ok: false, error: e.error, campo: /teléfono|\+56/i.test(e.error) ? "telefono" : "cargos" };
  const d = e.datos;
  const nombre = d.nombre.trim();
  const email = d.email.trim();
  if (nombre.length < 3) return { ok: false, error: "Escribe el nombre del contacto.", campo: "nombre" };
  if (email && !correoValido(email)) return { ok: false, error: "Ese correo no es válido.", campo: "email" };
  const cargos = d.cargos.map((c) => ({ ...c, cargo: c.cargo.trim() }));
  const malo = problemaDeCargos(cargos);
  if (malo) return { ok: false, error: malo, campo: "cargos" };
  const s = await getSucursal(d.sucursalId);
  if (!s) return { ok: false, error: "Esa sucursal ya no existe. Recarga la página." };
  try {
    await guardarContacto(
      null,
      { nombre, email: email || null, telefono: d.telefono ? `+56 ${telFmt(d.telefono)}` : null, activo: true, cargos },
      { id: sesion.usuario.id, email: sesion.usuario.email }
    );
  } catch (err) {
    if (err instanceof AlcanceInexistente) return { ok: false, error: `Un ${err.cual} elegido ya no existe. Recarga la página.`, campo: "cargos" };
    log.error("agregarContactoSucursal", { err });
    return { ok: false, error: "No se pudo guardar. Revisa los datos e inténtalo otra vez." };
  }
  await registrarActividad(sesion, {
    tipo: "maestro.contactos",
    texto: "creó el contacto",
    detalle: `${s.nombre}: ${nombre}`,
    enlace: `/admin/sucursales/${s.id}`,
  });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

const entradaQuitar = z.object({ sucursalId: idPositivo, contactoId: idPositivo, cargoId: idPositivo });

/** «✕» en «De la tienda»: le quita a la persona su cargo en esta sucursal. */
export async function quitarContactoSucursalAction(sucursalId: number, contactoId: number, cargoId: number): Promise<{ ok: boolean; error?: string }> {
  const sesion = await sesionConAlguno(["clientes.editar", "sucursales.editar"]);
  if (!sesion) return { ok: false, error: "No tienes permiso para editar contactos." };
  const e = validar(entradaQuitar, { sucursalId, contactoId, cargoId }, "quitarContactoSucursal");
  if (!e.ok) return e;
  const ct = await getContacto(e.datos.contactoId);
  const cargo = ct?.cargos.find((c) => c.id === e.datos.cargoId);
  if (!ct || !cargo || cargo.alcanceTipo !== "SUCURSAL" || cargo.alcanceId !== e.datos.sucursalId) {
    return { ok: false, error: "Ese contacto ya no estaba en esta tienda. Recarga la página." };
  }
  try {
    if (!(await quitarCargoDeContacto(ct.id, cargo.id!))) return { ok: false, error: "Ese contacto ya no estaba en esta tienda. Recarga la página." };
  } catch (err) {
    log.error("quitarContactoSucursal", { err });
    return { ok: false, error: "No se pudo quitar. Inténtalo otra vez." };
  }
  await registrarActividad(sesion, {
    tipo: "maestro.contactos",
    texto: "quitó un contacto de la sucursal",
    detalle: ct.nombre,
    enlace: `/admin/sucursales/${e.datos.sucursalId}`,
  });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/**
 * Alta masiva (#mSucMass): se crean todas juntas o ninguna. Si una fila no
 * sirve, `fila` dice cuál (desde 0) para marcarla en el formulario.
 */
export async function crearLoteSucursalesAction(
  filasPedidas: DatosSucursalLote[]
): Promise<{ ok: true; creadas: number } | { ok: false; error: string; fila?: number }> {
  const sesion = await sesionCon("sucursales.crear");
  if (!sesion) return { ok: false, error: "No tienes permiso para crear sucursales." };
  const entrada = validar(entradaSucursalesLote, { filas: filasPedidas }, "crearLoteSucursales");
  if (!entrada.ok) return { ok: false, error: entrada.error };
  const filas = entrada.datos.filas.map((f) => ({
    ...f,
    nombre: f.nombre.trim(),
    direccion: f.direccion.trim(),
    comuna: f.comuna.trim(),
    codigo: f.codigo?.trim() || null,
  }));
  if (!filas.length) return { ok: false, error: "No hay sucursales por crear." };
  const mala = filas.findIndex((f) => !f.nombre || !f.comuna || !f.region || (!f.mallId && !f.direccion));
  if (mala >= 0) return { ok: false, error: "Faltan el nombre, la dirección o la comuna.", fila: mala };
  try {
    const creadas = await crearLoteDeSucursales(filas);
    await registrarActividad(sesion, {
      tipo: "maestro.sucursales",
      texto: creadas === 1 ? "creó una sucursal" : `creó ${creadas} sucursales de una vez`,
      detalle: filas.slice(0, 3).map((f) => f.nombre).join(", ") + (filas.length > 3 ? ` y ${filas.length - 3} más` : ""),
      enlace: "/admin/sucursales",
    });
    revalidatePath("/admin", "layout");
    return { ok: true, creadas };
  } catch (err) {
    if (err instanceof FilaDeLoteInvalida) return { ok: false, error: err.message, fila: err.fila };
    const t = err instanceof Error ? err.message : String(err);
    if (/uq_sucursal_codigo/i.test(t)) return { ok: false, error: "Ese código ya lo usa otra sucursal." };
    if (/uq_sucursal_marca_nombre/i.test(t)) return { ok: false, error: "Este cliente ya tiene una sucursal con ese nombre." };
    log.error("crearLoteSucursales", { err });
    return { ok: false, error: "No se pudo crear ninguna. Revisa los datos e inténtalo otra vez." };
  }
}
