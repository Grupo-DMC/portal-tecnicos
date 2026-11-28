import { NextResponse } from "next/server";
import { getSesion } from "@/lib/auth";
import { actividadMasNueva, escucharActividad } from "@/lib/data/actividad-en-vivo";
import { enPanel } from "@/lib/roles";

// La campanita en vivo: Server-Sent Events. Manda `event: actividad` con el id
// de lo nuevo; la campanita trae entonces su bandeja. No renueva la sesión
// (RUTAS_SIN_RENOVAR en proxy.ts): tener el panel abierto no es usarlo.
//
// Cada conexión dura unos minutos y se cierra sola; el navegador se reconecta
// (EventSource lo hace solo) y en la reconexión el proxy vuelve a mirar la
// sesión: si venció, contesta 401 y la campanita deja de escuchar.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const DURACION_MS = 4 * 60_000;
const LATIDO_MS = 20_000;

export async function GET(req: Request) {
  const sesion = await getSesion();
  if (!sesion) return new NextResponse("No autorizado", { status: 401 });
  if (!enPanel(sesion)) return new NextResponse("No encontrada", { status: 404 });

  let desde = await actividadMasNueva().catch(() => 0);
  const cod = new TextEncoder();
  let cerrar = () => {};

  const flujo = new ReadableStream<Uint8Array>({
    start(controlador) {
      let cerrado = false;
      const enviar = (texto: string) => {
        if (cerrado) return;
        try {
          controlador.enqueue(cod.encode(texto));
        } catch {
          cerrar();
        }
      };
      const dejar = escucharActividad((id) => {
        if (id <= desde) return;
        desde = id;
        enviar(`event: actividad\ndata: ${id}\n\n`);
      });
      const latido = setInterval(() => enviar(": latido\n\n"), LATIDO_MS);
      const fin = setTimeout(() => cerrar(), DURACION_MS);
      cerrar = () => {
        if (cerrado) return;
        cerrado = true;
        dejar();
        clearInterval(latido);
        clearTimeout(fin);
        try {
          controlador.close();
        } catch {
          // Ya estaba cerrado.
        }
      };
      req.signal.addEventListener("abort", () => cerrar());
      enviar(`retry: 5000\nevent: hola\ndata: ${desde}\n\n`);
    },
    cancel() {
      cerrar();
    },
  });

  return new Response(flujo, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform: que nadie (ni la compresión de Next) lo junte en un solo envío.
      "Cache-Control": "private, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
