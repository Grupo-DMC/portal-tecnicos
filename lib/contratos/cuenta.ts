// «Mi cuenta» (panel-operacion.html › section[data-view="cuenta"]): lo que viaja entre
// la pantalla y /api/me. Las reglas de validación son las de la demo y se usan igual
// en el navegador (para avisar al tiro) y en el servidor (que es el que decide).

export interface DatosCuenta {
  id: number;
  /** El nombre que se muestra: el que puso la persona o, si no, el del correo. */
  nombre: string;
  email: string;
  /** Los 9 dígitos después del +56, con espacios («9 1234 5678»), o "". */
  telefono: string;
  /** URL de la foto (256 × 256), o null: se ven las iniciales. */
  foto: string | null;
  /** El nombre del rol, para la píldora («Administrador»). */
  rol: string;
  /** «Todo el sistema» para quien administra; si no, el nombre del rol. */
  permisos: string;
  /** «25/11/2026, 12:42», o "" si nunca entró. */
  ultimoAcceso: string;
  /** «03/2024». */
  miembroDesde: string;
}

export interface SesionDeEquipo {
  id: string;
  /** «Este equipo» para la actual; si no, «iPhone», «Mac»… */
  nombre: string;
  /** «Chrome en Windows, Santiago». */
  detalle: string;
  /** «Hace 2 horas»; la actual dice «Activa ahora» en la pantalla. */
  cuando: string;
  actual: boolean;
  tipo: "pc" | "phone";
}

export interface ListaSesiones {
  /** Con SESIONES_POR_EQUIPO apagado solo se conoce la de este equipo. */
  porEquipo: boolean;
  sesiones: SesionDeEquipo[];
}

/** Errores por campo, con los textos de la demo. */
export type ErroresCuenta = Partial<Record<"nombre" | "email" | "telefono" | "actual" | "nueva" | "general", string>>;

export const LARGO_MINIMO_CLAVE = 10;
export const FOTO_MAX_BYTES = 2 * 1024 * 1024;
export const FOTO_LADO = 256;
export const FOTO_TIPOS = ["image/png", "image/jpeg", "image/webp"] as const;

export const MENSAJE = {
  nombre: "Escribe tu nombre.",
  email: "Ese correo no es válido.",
  telefono: "Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789).",
  fotoTipo: "Usa una imagen JPG, PNG o WebP.",
  fotoPeso: "La imagen pesa más de 2 MB. Prueba con una más liviana.",
  fotoLeer: "No pudimos leer esa imagen.",
  claveActual: "La contraseña actual no es correcta.",
} as const;

export const correoValido = (m: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m);

/** Solo los dígitos del teléfono, sin el +56 si lo trae. */
export function digitosTelefono(v: string | null | undefined): string {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("56") ? d.slice(2) : d;
}

/** «922345678» → «9 2234 5678». Otra cantidad de dígitos queda tal cual. */
export function telefonoLegible(v: string | null | undefined): string {
  const d = digitosTelefono(v);
  return d.length === 9 ? `${d[0]} ${d.slice(1, 5)} ${d.slice(5)}` : String(v ?? "").trim();
}

/** Como se guarda en la base: «+56 9 1234 5678» (el mismo formato que el resto del sistema). */
export function telefonoParaGuardar(v: string): string | null {
  const d = digitosTelefono(v);
  return d ? `+56 ${d[0]} ${d.slice(1, 5)} ${d.slice(5)}` : null;
}

/** Valida los datos como la demo (mcDatos submit). */
export function validarDatosCuenta(d: { nombre: string; email: string; telefono: string }): ErroresCuenta {
  const e: ErroresCuenta = {};
  if (d.nombre.trim().length < 2) e.nombre = MENSAJE.nombre;
  if (!correoValido(d.email.trim().toLowerCase()) || d.email.length > 160) e.email = MENSAJE.email;
  const t = d.telefono.replace(/\s/g, "");
  if (t && !/^\d{9}$/.test(t)) e.telefono = MENSAJE.telefono;
  return e;
}

/** Las cuatro reglas de la contraseña, en el orden de la demo (mcPassCheck). */
export function reglasClave(actual: string, nueva: string, repetida: string, email: string): [boolean, string][] {
  const correo = email.toLowerCase();
  const local = correo.split("@")[0];
  const n = nueva.toLowerCase();
  return [
    [nueva.length >= LARGO_MINIMO_CLAVE, `Al menos ${LARGO_MINIMO_CLAVE} caracteres`],
    [!!nueva && !(local && n.includes(local)) && n !== correo, "Distinta de tu correo"],
    [!!nueva && nueva !== actual, "Distinta de la actual"],
    [!!repetida && nueva === repetida, "Las dos nuevas coinciden"],
  ];
}

/** 0 (vacía), 1 Débil, 2 Aceptable, 3 Fuerte. */
export function fuerzaClave(p: string): 0 | 1 | 2 | 3 {
  if (!p) return 0;
  let sc = 0;
  if (p.length >= 10) sc++;
  if (p.length >= 14) sc++;
  if (/[A-ZÁÉÍÓÚÑ]/.test(p) && /[a-záéíóúñ]/.test(p)) sc++;
  if (/\d/.test(p)) sc++;
  if (/[^A-Za-z0-9]/.test(p)) sc++;
  return sc <= 1 ? 1 : sc <= 3 ? 2 : 3;
}

export const ETIQUETA_FUERZA = ["", "Débil", "Aceptable", "Fuerte"] as const;
