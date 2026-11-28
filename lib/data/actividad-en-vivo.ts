import "server-only";
import { consulta, num } from "@/lib/data/sql";
import { T } from "@/lib/db/esquema";
import { log } from "@/lib/log";

// La campanita en vivo (GET /api/notificaciones/en-vivo, Server-Sent Events).
//
// Cada servidor lleva la cuenta de la actividad más nueva y avisa a sus
// conexiones abiertas cuando sube:
//   - lo que se registra en este mismo servidor avisa al instante
//     (registrarActividad llama a avisarActividadNueva);
//   - lo que se registra en otro (en Vercel hay varias instancias) se ve con un
//     solo sondeo compartido cada CADA_MS, mientras haya alguien escuchando.
// La conexión solo dice «hay algo nuevo» y su id: la campanita trae su bandeja
// por GET /api/notificaciones, que filtra por permisos y preferencias.

const CADA_MS = 3000;

type Oyente = (id: number) => void;

interface Estado {
  oyentes: Set<Oyente>;
  ultimo: number;
  timer: ReturnType<typeof setInterval> | null;
}

// En globalThis para que el registro y la ruta compartan el mismo estado aunque
// el empaquetador los separe en módulos distintos.
const g = globalThis as unknown as { __dmcActividadEnVivo?: Estado };
const estado: Estado = (g.__dmcActividadEnVivo ??= { oyentes: new Set(), ultimo: 0, timer: null });

function emitir(id: number) {
  if (id <= estado.ultimo) return;
  estado.ultimo = id;
  for (const o of estado.oyentes) {
    try {
      o(id);
    } catch {
      // Una conexión rota no frena a las demás.
    }
  }
}

async function sondear() {
  try {
    const [f] = await consulta<{ id: unknown }>(`SELECT ISNULL(MAX(id), 0) AS id FROM ${T.actividad}`);
    emitir(num(f?.id ?? 0));
  } catch (err) {
    log.warn("actividad.en-vivo.sondeo", { err });
  }
}

/** Lo llama registrarActividad: las conexiones de este servidor se enteran sin esperar el sondeo. */
export function avisarActividadNueva(id: number): void {
  emitir(id);
}

/** El id más nuevo conocido (lo lee de la base si todavía no se sabe). */
export async function actividadMasNueva(): Promise<number> {
  if (estado.ultimo === 0) await sondear();
  return estado.ultimo;
}

/** Escucha la actividad nueva. Devuelve con qué dejar de escuchar. */
export function escucharActividad(oyente: Oyente): () => void {
  estado.oyentes.add(oyente);
  estado.timer ??= setInterval(() => void sondear(), CADA_MS);
  return () => {
    estado.oyentes.delete(oyente);
    if (estado.oyentes.size === 0 && estado.timer) {
      clearInterval(estado.timer);
      estado.timer = null;
    }
  };
}
