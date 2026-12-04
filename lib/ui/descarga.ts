export type ArchivoADescargar = { url: string; nombre: string };

/** Extensión según el tipo MIME ("image/jpeg" → "jpg"); cae en `porDefecto`. */
export function extensionDe(mime: string | null | undefined, porDefecto: string): string {
  const sub = mime?.split("/")[1]?.split(";")[0]?.trim();
  if (!sub) return porDefecto;
  return sub === "jpeg" ? "jpg" : sub === "quicktime" ? "mov" : sub;
}

/** Entrega al usuario un archivo armado en el navegador, con ese nombre. */
export function guardarArchivo(blob: Blob, nombre: string): void {
  const objeto = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = objeto;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(objeto), 10_000);
}

/**
 * Baja los archivos y los entrega juntos en un solo .zip. Va sin comprimir
 * (nivel 0): fotos y videos ya vienen comprimidos y así no se gasta tiempo ni
 * memoria. Un archivo que falla no frena los demás. Devuelve cuántos entraron
 * al zip; si ninguno, no descarga nada.
 */
export async function descargarZip(archivos: ArchivoADescargar[], nombreZip: string): Promise<number> {
  const { zipSync } = await import("fflate");
  const entradas: Record<string, Uint8Array> = {};
  for (const a of archivos) {
    try {
      const res = await fetch(a.url);
      if (!res.ok) continue;
      entradas[a.nombre] = new Uint8Array(await res.arrayBuffer());
    } catch {
      // Se sigue con el resto.
    }
  }
  const n = Object.keys(entradas).length;
  if (n === 0) return 0;

  const zip = zipSync(entradas, { level: 0 });
  guardarArchivo(new Blob([zip as BlobPart], { type: "application/zip" }), nombreZip);
  return n;
}

/** Un archivo del .zip de multimedia, con de dónde sale. */
export interface ArchivoMultimedia extends ArchivoADescargar {
  tipo: "FOTO" | "VIDEO";
  id: number;
}

/**
 * Lo que va en el .zip de multimedia de un acta: las fotos y los videos del
 * cliente (nunca los internos), con los nombres que tienen dentro del zip. Lo
 * usan la descarga del panel y el correo, para que entreguen el mismo zip.
 */
export function archivosMultimedia(
  visita: {
    folio: string;
    fotos?: { id: number; archivoUrl: string; interno?: boolean }[];
    videos?: { id: number; archivoUrl: string; mime: string; interno?: boolean }[];
  },
  tipo: "fotos" | "videos" | "multimedia" = "multimedia"
): ArchivoMultimedia[] {
  const fotos: ArchivoMultimedia[] = (visita.fotos ?? [])
    .filter((f) => !f.interno)
    .map((f, i) => ({ tipo: "FOTO", id: f.id, url: f.archivoUrl, nombre: `${visita.folio} - foto ${i + 1}.jpeg` }));
  const videos: ArchivoMultimedia[] = (visita.videos ?? [])
    .filter((v) => !v.interno)
    .map((v, i) => ({
      tipo: "VIDEO",
      id: v.id,
      url: v.archivoUrl,
      nombre: `${visita.folio} - video ${i + 1}.${extensionDe(v.mime, "mp4")}`,
    }));
  return tipo === "fotos" ? fotos : tipo === "videos" ? videos : [...fotos, ...videos];
}
