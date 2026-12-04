import type { Visita } from "@/lib/types";
import { guardarArchivo } from "@/lib/ui/descarga";
import { nombreArchivoActa, nombreZipActas } from "@/lib/ui/nombre-acta";
import { plural } from "@/lib/ui/plural";
import { armarZip } from "@/lib/ui/zip";
import { NOMBRE_CONSTANCIA, armarArchivosZip, reunirActas } from "@/lib/ui/zip-actas";

// La descarga «acta más lo adjunto», en el navegador: la usan «Descargar actas»
// de la lista de visitas y «Descargar todo» de un acta.

export interface DescargaActas {
  /** Cuántas actas se entregaron. Con 0 no se descargó nada. */
  bajadas: number;
  /** Salió un PDF suelto y no un .zip. */
  comoPdf: boolean;
  /** Folios cuyo PDF no se pudo bajar. */
  fallidas: string[];
  /** Archivos adjuntos que no se pudieron incluir; van anotados en el .zip. */
  incidencias: string[];
}

/**
 * Reúne el PDF de cada acta con sus fotos, videos y adjuntos (nunca los
 * internos, ver mediosDelActa) y lo entrega. Una sola acta sin nada que
 * acompañe baja como PDF suelto; el resto, en un .zip con una carpeta por local.
 */
export async function descargarActasCompletas(visitas: Pick<Visita, "folio" | "sucursal" | "cliente">[]): Promise<DescargaActas> {
  const { actas, fallidas, incidencias } = await reunirActas(visitas);
  if (actas.length === 0) return { bajadas: 0, comoPdf: false, fallidas, incidencias };
  const comoPdf = actas.length === 1 && actas[0].medios.length === 0 && incidencias.length === 0;
  guardarArchivo(
    comoPdf ? new Blob([actas[0].pdf as BlobPart], { type: "application/pdf" }) : armarZip(armarArchivosZip(actas, incidencias)),
    comoPdf ? nombreArchivoActa(actas[0].visita) : nombreZipActas(actas.map((x) => x.visita))
  );
  return { bajadas: actas.length, comoPdf, fallidas, incidencias };
}

/** El aviso final: cuántas actas bajaron y qué quedó fuera. `omitidas` son las que no tenían acta cerrada. */
export function textoDescargaActas({ bajadas, fallidas, incidencias }: DescargaActas, omitidas = 0): string {
  const notas = [
    omitidas ? `${omitidas} sin acta cerrada` : "",
    fallidas.length ? `no se pudo: ${fallidas.join(", ")}` : "",
    incidencias.length ? `${plural(incidencias.length, "archivo", "archivos")} sin incluir, ver ${NOMBRE_CONSTANCIA}` : "",
  ].filter(Boolean);
  return `${plural(bajadas, "acta descargada", "actas descargadas")}${notas.length ? ` (${notas.join("; ")})` : ""}.`;
}
