import { NextResponse } from "next/server";
import { getSesion } from "@/lib/auth";
import { getLogoDeCliente } from "@/lib/data/cliente-logo";
import { cabecerasEvidencia, mimeSeguro } from "@/lib/evidencia-http";
import { tiene } from "@/lib/permisos";
import { enPanel } from "@/lib/roles";

// Logo de un cliente (lista y ficha de Clientes). Los bytes los guarda
// sys_clientes en clientes.cliente_logo; esta app solo los lee (ver
// lib/data/cliente-logo.ts). Lo ve quien puede ver clientes en el panel.
// Sin logo, o si la base no tiene la tabla, 404 y la pantalla deja la inicial.

export const dynamic = "force-dynamic";

/**
 * La URL trae ?v=<actualizado_en>: si el logo cambia, cambia la URL, así que el
 * navegador puede guardarlo un día sin ver uno viejo. Privada: no lo guarda
 * ningún proxy intermedio. Sin ?v= se revalida siempre.
 */
const CACHE_CON_VERSION = "private, max-age=86400";
const CACHE_SIN_VERSION = "private, no-cache";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await getSesion();
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  // Lo mismo que pide la página de Clientes (sesionCon): estar en el panel y poder ver clientes.
  if (!enPanel(sesion) || !tiene(sesion.permisos, "clientes.ver")) return new NextResponse("Sin permiso", { status: 403 });

  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) return new NextResponse("No encontrado", { status: 404 });

  const logo = await getLogoDeCliente(id);
  if (!logo) return new NextResponse("No encontrado", { status: 404, headers: { "Cache-Control": "private, no-store" } });

  const conVersion = new URL(req.url).searchParams.has("v");
  return new NextResponse(new Uint8Array(logo.bytes), {
    headers: {
      ...cabecerasEvidencia(mimeSeguro(logo.mime, "imagen")),
      "Cache-Control": conVersion ? CACHE_CON_VERSION : CACHE_SIN_VERSION,
      "Content-Length": String(logo.bytes.length),
    },
  });
}
