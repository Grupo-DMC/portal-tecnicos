// Cómo se nombra un equipo con sesión abierta en «Mi cuenta» (panel-operacion.html ›
// «Dónde tienes la sesión abierta»): «iPhone» y «Safari en iOS 18, Santiago». Lógica pura:
// se prueba sin navegador.

export type TipoEquipo = "pc" | "phone";

export interface Equipo {
  /** «iPhone», «Celular Android», «Mac», «Computador con Windows»… */
  nombre: string;
  /** «Chrome en Windows», «Safari en iOS 18». */
  navegador: string;
  tipo: TipoEquipo;
}

function navegadorDe(ua: string): string {
  if (/EdgA?\/|Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser\//.test(ua)) return "Samsung Internet";
  if (/Firefox\/|FxiOS\//.test(ua)) return "Firefox";
  if (/CriOS\//.test(ua)) return "Chrome";
  if (/Chrome\/|Chromium\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "Un navegador";
}

function sistemaDe(ua: string): { so: string; nombre: string; tipo: TipoEquipo } {
  const ios = /\b(iPhone|iPad|iPod)\b.*?OS (\d+)/.exec(ua);
  if (ios) {
    const nombre = ios[1] === "iPod" ? "iPod" : ios[1];
    return { so: `${ios[1] === "iPad" ? "iPadOS" : "iOS"} ${ios[2]}`, nombre, tipo: ios[1] === "iPad" ? "pc" : "phone" };
  }
  const android = /Android (\d+)/.exec(ua);
  if (android) {
    const tablet = !/Mobile/.test(ua);
    return { so: `Android ${android[1]}`, nombre: tablet ? "Tablet Android" : "Celular Android", tipo: tablet ? "pc" : "phone" };
  }
  if (/Windows/.test(ua)) return { so: "Windows", nombre: "Computador con Windows", tipo: "pc" };
  if (/Macintosh|Mac OS X/.test(ua)) return { so: "macOS", nombre: "Mac", tipo: "pc" };
  if (/CrOS/.test(ua)) return { so: "ChromeOS", nombre: "Chromebook", tipo: "pc" };
  if (/Linux/.test(ua)) return { so: "Linux", nombre: "Computador con Linux", tipo: "pc" };
  return { so: "", nombre: "Equipo desconocido", tipo: "pc" };
}

/** Lo que se sabe del equipo por su User-Agent. */
export function equipoDe(agente: string | null | undefined): Equipo {
  const ua = String(agente ?? "");
  if (!ua) return { nombre: "Equipo desconocido", navegador: "Navegador desconocido", tipo: "pc" };
  const { so, nombre, tipo } = sistemaDe(ua);
  const nav = navegadorDe(ua);
  return { nombre, navegador: so ? `${nav} en ${so}` : nav, tipo };
}

/** «Chrome en Windows, Santiago» (sin ciudad si no se sabe). */
export function detalleEquipo(agente: string | null | undefined, ciudad: string | null | undefined): string {
  const { navegador } = equipoDe(agente);
  const lugar = String(ciudad ?? "").trim();
  return lugar ? `${navegador}, ${lugar}` : navegador;
}

/** «Hace un momento», «Hace 12 min», «Hace 2 horas», «Ayer, 18:10», «24 nov, 18:10». */
export function cuandoSeVio(vistaEn: string, ahora: Date = new Date()): string {
  const f = new Date(vistaEn);
  if (Number.isNaN(f.getTime())) return "";
  const min = Math.floor((ahora.getTime() - f.getTime()) / 60000);
  if (min < 1) return "Hace un momento";
  if (min < 60) return `Hace ${min} min`;
  const hm = `${String(f.getHours()).padStart(2, "0")}:${String(f.getMinutes()).padStart(2, "0")}`;
  const cero = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((cero(ahora) - cero(f)) / 864e5);
  if (dias === 0) {
    const h = Math.floor(min / 60);
    return h === 1 ? "Hace 1 hora" : `Hace ${h} horas`;
  }
  if (dias === 1) return `Ayer, ${hm}`;
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
  return `${f.getDate()} ${meses[f.getMonth()]}, ${hm}`;
}
