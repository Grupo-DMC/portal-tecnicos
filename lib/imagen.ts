// Validación de imágenes por sus primeros bytes. Sin SQL ni "server-only":
// es lógica pura y se prueba sola.

export const MAX_BYTES_IMAGEN = 8 * 1024 * 1024;

/** Formatos de imagen que se aceptan. SVG y similares quedan fuera: pueden llevar scripts. */
export const MIMES_IMAGEN = ["image/jpeg", "image/png", "image/webp"] as const;

/** El tipo real de la imagen según sus primeros bytes, o null si no es uno permitido. */
export function mimeDeImagen(b: Buffer): (typeof MIMES_IMAGEN)[number] | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (b.length >= 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

/**
 * "data:image/jpeg;base64,AAA…" → { mime, bytes }. Null si no es una imagen
 * permitida. El mime sale de los bytes, no de lo que declara el cliente.
 */
export function decodificarImagen(dataUrl: string): { mime: string; bytes: Buffer } | null {
  const m = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl ?? "").trim());
  if (!m) return null;
  const bytes = Buffer.from(m[1].replace(/\s+/g, ""), "base64");
  if (!bytes.length || bytes.length > MAX_BYTES_IMAGEN) return null;
  const mime = mimeDeImagen(bytes);
  return mime ? { mime, bytes } : null;
}

/**
 * Ancho y alto de una imagen JPEG, PNG o WebP leyendo su cabecera, o null si
 * no se pudo. Sirve para comprobar en el servidor el recorte de la foto de perfil.
 */
export function dimensionesImagen(b: Buffer): { ancho: number; alto: number } | null {
  const mime = mimeDeImagen(b);
  if (mime === "image/png") {
    if (b.length < 24 || b.toString("latin1", 12, 16) !== "IHDR") return null;
    return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
  }
  if (mime === "image/jpeg") {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marca = b[i + 1];
      // Marcas sin largo: relleno (0xFF) y reinicios.
      if (marca === 0xff) {
        i++;
        continue;
      }
      const largo = b.readUInt16BE(i + 2);
      // SOF0…SOF15, salvo DHT (C4), JPG (C8) y DAC (CC).
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
      }
      i += 2 + largo;
    }
    return null;
  }
  if (mime === "image/webp") {
    const tipo = b.toString("latin1", 12, 16);
    if (tipo === "VP8X" && b.length >= 30) return { ancho: 1 + b.readUIntLE(24, 3), alto: 1 + b.readUIntLE(27, 3) };
    if (tipo === "VP8 " && b.length >= 30) return { ancho: b.readUInt16LE(26) & 0x3fff, alto: b.readUInt16LE(28) & 0x3fff };
    if (tipo === "VP8L" && b.length >= 25) {
      const bits = b.readUInt32LE(21);
      return { ancho: (bits & 0x3fff) + 1, alto: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  return null;
}
