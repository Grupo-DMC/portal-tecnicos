// Cómo se muestra una cuenta del panel (Mi cuenta, menú lateral). Lógica pura.

/** El nombre que escribió la persona o, si no hay, el que se arma con su correo. */
export function nombreVisible(nombre: string | null | undefined, email: string): string {
  const propio = String(nombre ?? "").trim();
  if (propio) return propio;
  return email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(" ");
}

/** Hasta dos iniciales para el avatar sin foto. */
export function iniciales(nombre: string): string {
  return (
    nombre
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

/** URL de la foto de perfil; la versión cambia al subir otra y evita ver la vieja. */
export function urlFotoUsuario(usuarioId: number, version: string | null): string | null {
  return version ? `/api/usuario/foto/${usuarioId}?v=${encodeURIComponent(version)}` : null;
}

/**
 * Recorta al centro en cuadrado de `lado` × `lado` px, en JPEG (como mcPhoto de la
 * demo: 256 px, calidad 0,86). Solo en el navegador. El servidor comprueba el tamaño.
 */
export async function prepararFotoPerfil(archivo: File, lado = 256): Promise<Blob> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("No se pudo leer la imagen."));
      i.src = url;
    });
    const corte = Math.min(img.naturalWidth, img.naturalHeight);
    if (!corte) throw new Error("No se pudo leer la imagen.");
    const canvas = document.createElement("canvas");
    canvas.width = lado;
    canvas.height = lado;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo preparar la imagen.");
    // Fondo blanco: un PNG transparente pasado a JPEG quedaría con negro.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, lado, lado);
    ctx.drawImage(img, (img.naturalWidth - corte) / 2, (img.naturalHeight - corte) / 2, corte, corte, 0, 0, lado, lado);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo preparar la imagen."))), "image/jpeg", 0.86)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
