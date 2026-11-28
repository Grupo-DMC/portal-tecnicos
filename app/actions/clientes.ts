"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sesionCon, sesionConAlguno } from "@/lib/auth";
import { registrarActividad } from "@/lib/data/actividad";
import { historialDeCliente, quitarContactoDeCliente, type PaginaHistorial } from "@/lib/data/clientes-ficha";
import { AlcanceInexistente, guardarContacto } from "@/lib/data/contactos";
import { getCliente, listarMarcas } from "@/lib/data/maestros";
import { log } from "@/lib/log";
import { idPositivo, texto, validar } from "@/lib/validacion/comun";
import { ESTADO_VISITA_LABEL } from "@/lib/ui/estado";
import type { EstadoVisita } from "@/lib/types";

// La ficha del cliente (panel-operacion.html › renderCliente): el historial
// paginado en el servidor y los contactos del formulario #mCon.

const ESTADOS = Object.keys(ESTADO_VISITA_LABEL) as [EstadoVisita, ...EstadoVisita[]];

const entradaHistorial = z.object({
  clienteId: idPositivo,
  q: texto(100),
  estado: z.union([z.enum(ESTADOS), z.literal("")]),
  pagina: z.number().int().min(1).max(100_000),
});

export async function historialClienteAction(
  clienteId: number,
  filtro: { q: string; estado: EstadoVisita | ""; pagina: number }
): Promise<{ ok: true; pagina: PaginaHistorial } | { ok: false; error: string }> {
  if (!(await sesionCon("clientes.ver")) || !(await sesionCon("visitas.ver"))) {
    return { ok: false, error: "No tienes permiso para ver las visitas." };
  }
  const e = validar(entradaHistorial, { clienteId, ...filtro }, "historialCliente");
  if (!e.ok) return e;
  try {
    return { ok: true, pagina: await historialDeCliente(e.datos.clienteId, e.datos) };
  } catch (err) {
    log.error("historialCliente", { err });
    return { ok: false, error: "No se pudo cargar el historial." };
  }
}

/** Los 9 dígitos que van después de +56, o vacío. */
const entradaContactoCliente = z.object({
  clienteId: idPositivo,
  marcaId: idPositivo.nullable(),
  nombre: texto(120),
  cargo: texto(80),
  email: texto(160),
  telefono: z.string().regex(/^(\d{9})?$/, "Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789)."),
  recibeActas: z.boolean(),
});

const correoValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const telFmt = (d: string) => `${d[0]} ${d.slice(1, 5)} ${d.slice(5)}`;

/**
 * Agrega un contacto a la ficha del cliente (#mCon de la demo): una persona
 * nueva con un cargo en la empresa o en una de sus marcas. El cargo es
 * opcional: sin él se guarda vacío y la ficha dice «Sin cargo».
 */
export async function agregarContactoClienteAction(datos: z.input<typeof entradaContactoCliente>): Promise<{ ok: boolean; error?: string; campo?: "nombre" | "email" | "telefono" }> {
  const sesion = await sesionConAlguno(["clientes.editar", "sucursales.editar"]);
  if (!sesion) return { ok: false, error: "No tienes permiso para editar contactos." };
  const e = validar(entradaContactoCliente, datos, "agregarContactoCliente");
  if (!e.ok) return { ok: false, error: e.error, campo: /teléfono|\+56/i.test(e.error) ? "telefono" : undefined };
  const d = e.datos;
  const nombre = d.nombre.trim();
  const email = d.email.trim();
  if (nombre.length < 3) return { ok: false, error: "Escribe el nombre del contacto.", campo: "nombre" };
  if (!email) return { ok: false, error: "Escribe el correo: es por donde le llegan las actas.", campo: "email" };
  if (!correoValido(email)) return { ok: false, error: "Ese correo no es válido.", campo: "email" };
  const cliente = await getCliente(d.clienteId);
  if (!cliente) return { ok: false, error: "Ese cliente ya no existe. Recarga la página." };
  if (d.marcaId !== null) {
    const marcas = await listarMarcas({ clienteId: d.clienteId });
    if (!marcas.some((m) => m.id === d.marcaId)) return { ok: false, error: "Esa marca no es de este cliente. Recarga la página." };
  }
  try {
    await guardarContacto(
      null,
      {
        nombre,
        email,
        telefono: d.telefono ? `+56 ${telFmt(d.telefono)}` : null,
        activo: true,
        recibeActas: d.recibeActas,
        cargos: [
          d.marcaId === null
            ? { cargo: d.cargo.trim(), alcanceTipo: "CLIENTE", alcanceId: d.clienteId, alcanceTexto: null }
            : { cargo: d.cargo.trim(), alcanceTipo: "MARCA", alcanceId: d.marcaId, alcanceTexto: null },
        ],
      },
      { id: sesion.usuario.id, email: sesion.usuario.email }
    );
  } catch (err) {
    if (err instanceof AlcanceInexistente) return { ok: false, error: `Un ${err.cual} elegido ya no existe. Recarga la página.` };
    log.error("agregarContactoCliente", { err });
    return { ok: false, error: "No se pudo guardar. Revisa los datos e inténtalo otra vez." };
  }
  await registrarActividad(sesion, {
    tipo: "maestro.contactos",
    texto: "creó el contacto",
    detalle: `${cliente.nombreFantasia}: ${nombre}`,
    enlace: `/admin/clientes/${d.clienteId}`,
  });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

const entradaQuitar = z.object({ contactoId: idPositivo, clienteId: idPositivo });

/** «Quitar» de la ficha: saca a la persona de los contactos del cliente y de sus marcas. */
export async function quitarContactoClienteAction(contactoId: number, clienteId: number): Promise<{ ok: boolean; error?: string }> {
  const sesion = await sesionConAlguno(["clientes.editar", "sucursales.editar"]);
  if (!sesion) return { ok: false, error: "No tienes permiso para editar contactos." };
  const e = validar(entradaQuitar, { contactoId, clienteId }, "quitarContactoCliente");
  if (!e.ok) return e;
  try {
    const n = await quitarContactoDeCliente(e.datos.contactoId, e.datos.clienteId);
    if (!n) return { ok: false, error: "Ese contacto ya no estaba en esta ficha. Recarga la página." };
  } catch (err) {
    log.error("quitarContactoCliente", { err });
    return { ok: false, error: "No se pudo quitar. Inténtalo otra vez." };
  }
  await registrarActividad(sesion, {
    tipo: "maestro.contactos",
    texto: "quitó un contacto del cliente",
    detalle: `Contacto ${e.datos.contactoId}`,
    enlace: `/admin/clientes/${e.datos.clienteId}`,
  });
  revalidatePath("/admin", "layout");
  return { ok: true };
}
