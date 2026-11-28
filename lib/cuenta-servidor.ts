import "server-only";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getSesion, ipDeLaPeticion, sidActual, type Sesion } from "@/lib/auth";
import { getPerfil } from "@/lib/data/cuenta";
import { intentoBloqueado, registrarIntento } from "@/lib/data/intentos-login";
import { listarSesionesEquipo, sesionesPorEquipo } from "@/lib/data/sesiones";
import { getUsuarioPorId } from "@/lib/data/usuarios";
import { verificarPassword } from "@/lib/password";
import { enPanel } from "@/lib/roles";
import { nombreVisible, urlFotoUsuario } from "@/lib/ui/cuenta";
import { cuandoSeVio, detalleEquipo, equipoDe } from "@/lib/ui/equipo";
import { telefonoLegible, type DatosCuenta, type ListaSesiones } from "@/lib/contratos/cuenta";

// Lo común de /api/me/*: «Mi cuenta» del panel. Cada ruta toca solo la cuenta
// de la sesión; ninguna recibe un id de usuario.

/** La sesión de alguien del panel, o null. El técnico no tiene Mi cuenta del panel. */
export async function sesionDelPanel(): Promise<Sesion | null> {
  const sesion = await getSesion();
  return sesion && enPanel(sesion) ? sesion : null;
}

export const SIN_SESION = () => NextResponse.json({ ok: false, error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
export const SIN_CACHE = { "Cache-Control": "private, no-store" } as const;

const dos = (n: string) => n.padStart(2, "0");

/** 'YYYY-MM-DDTHH:mm:ss' → «25/11/2026, 12:42». */
function fechaHora(ts: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(ts ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}, ${m[4]}:${m[5]}` : "";
}

/** 'YYYY-MM-DD…' → «03/2024». */
function mesAnio(ts: string | null): string {
  const m = /^(\d{4})-(\d{2})/.exec(ts ?? "");
  return m ? `${dos(m[2])}/${m[1]}` : "";
}

export async function datosCuenta(sesion: Sesion): Promise<DatosCuenta | null> {
  const perfil = await getPerfil(sesion.usuario.id);
  if (!perfil) return null;
  const admin = sesion.usuario.roles.includes("ADMIN");
  return {
    id: perfil.id,
    nombre: nombreVisible(perfil.nombre, perfil.email),
    email: perfil.email,
    telefono: telefonoLegible(perfil.telefono),
    foto: urlFotoUsuario(perfil.id, perfil.fotoVersion),
    rol: sesion.rolNombre,
    permisos: admin ? "Todo el sistema" : sesion.rolNombre,
    ultimoAcceso: fechaHora(perfil.ultimoAccesoEn),
    miembroDesde: mesAnio(perfil.creadoEn),
  };
}

/**
 * Comprueba la clave actual con el mismo freno que el login: con una sesión
 * abierta en un equipo ajeno no se pueden probar claves sin límite.
 */
export async function claveActualCorrecta(sesion: Sesion, actual: string): Promise<"ok" | "mala" | "bloqueada"> {
  const ip = await ipDeLaPeticion();
  const email = sesion.usuario.email;
  if (await intentoBloqueado(email, ip)) return "bloqueada";
  const registro = await getUsuarioPorId(sesion.usuario.id);
  const valida = !!registro && (await verificarPassword(actual, registro.passwordHash));
  await registrarIntento(email, ip, valida);
  return valida ? "ok" : "mala";
}

export const MENSAJE_BLOQUEO = "Demasiados intentos seguidos. Espera 15 minutos y vuelve a intentarlo.";

/** Las sesiones abiertas de la cuenta, con la de este equipo primero. */
export async function listaSesiones(sesion: Sesion): Promise<ListaSesiones> {
  const h = await headers();
  if (!sesionesPorEquipo()) {
    // Sin sesiones por equipo solo se sabe de este navegador.
    const ciudad = h.get("x-vercel-ip-city");
    return {
      porEquipo: false,
      sesiones: [
        {
          id: "actual",
          nombre: "Este equipo",
          detalle: detalleEquipo(h.get("user-agent"), ciudad ? safeDecode(ciudad) : null),
          cuando: "",
          actual: true,
          tipo: equipoDe(h.get("user-agent")).tipo,
        },
      ],
    };
  }
  const sid = await sidActual();
  const filas = await listarSesionesEquipo(sesion.usuario.id);
  const sesiones = filas.map((f) => ({
    id: f.id,
    nombre: f.id === sid ? "Este equipo" : equipoDe(f.agente).nombre,
    detalle: detalleEquipo(f.agente, f.ciudad),
    cuando: cuandoSeVio(f.vistaEn),
    actual: f.id === sid,
    tipo: equipoDe(f.agente).tipo,
  }));
  // Un token de antes (sin sid) no tiene fila: igual se muestra este equipo.
  if (!sesiones.some((s) => s.actual)) {
    sesiones.unshift({
      id: "actual",
      nombre: "Este equipo",
      detalle: detalleEquipo(h.get("user-agent"), null),
      cuando: "",
      actual: true,
      tipo: equipoDe(h.get("user-agent")).tipo,
    });
  }
  sesiones.sort((a, b) => Number(b.actual) - Number(a.actual));
  return { porEquipo: true, sesiones };
}

function safeDecode(v: string): string | null {
  try {
    return decodeURIComponent(v);
  } catch {
    return null;
  }
}

/** Lee el JSON del cuerpo, o null si no es JSON. */
export async function cuerpoJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const j = (await req.json()) as unknown;
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
