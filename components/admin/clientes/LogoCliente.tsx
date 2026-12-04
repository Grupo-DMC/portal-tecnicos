"use client";

// El cuadrado del cliente (cl-mono): su logo si sys_clientes le cargó uno
// (clientes.cliente_logo, ver lib/data/cliente-logo.ts) o, si no, las iniciales
// como en la demo. Si la imagen no llega (404, sin red), vuelve a las iniciales.

import { useState } from "react";
import { mono } from "./comun";

/** URL del logo; la versión (actualizado_en) cambia al subir otro y evita ver el viejo. */
export function urlLogoCliente(clienteId: number, version: string | null | undefined): string | null {
  return version ? `/api/cliente/logo/${clienteId}?v=${encodeURIComponent(version)}` : null;
}

export default function LogoCliente({
  clienteId,
  nombre,
  version,
  tamano,
}: {
  clienteId: number;
  nombre: string;
  /** Marca de tiempo del logo, o null si el cliente no tiene. */
  version: string | null | undefined;
  /** Variante de tamaño de .cl-mono (lg en la ficha). */
  tamano?: "lg";
}) {
  const url = urlLogoCliente(clienteId, version);
  // Se recuerda la URL que falló: si llega otra versión, se vuelve a intentar.
  const [fallida, setFallida] = useState<string | null>(null);
  const conLogo = url !== null && fallida !== url;
  const clase = ["cl-mono", tamano, conLogo ? "con-logo" : null].filter(Boolean).join(" ");
  return (
    <span className={clase} aria-hidden="true">
      {conLogo ? (
        // eslint-disable-next-line @next/next/no-img-element -- ruta propia con sesión; next/image no aporta acá
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFallida(url)}
          // Si falló antes de hidratar, onError ya no llega: se mira al montar.
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFallida(url);
          }}
        />
      ) : (
        mono(nombre)
      )}
    </span>
  );
}
