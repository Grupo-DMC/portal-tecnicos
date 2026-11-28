// Constantes de la lista y la ficha de sucursales que comparten el servidor y el navegador.

export const POR_PAGINA_SUCURSALES = 20;
export const POR_PAGINA_HISTORIAL_SUCURSAL = 15;

/** suS.f de la demo. `mall` es el id, «calle» (sin mall) o vacío. */
export interface FiltroSucursales {
  q: string;
  cliente: string;
  mall: string;
  region: string;
  comuna: string;
  gar: "" | "si" | "no";
  rem: "" | "si" | "no";
  plan: "" | "si" | "no";
  est: "" | "activa" | "inactiva";
  pagina: number;
}

/** SU_F0 de la demo: solo las activas. */
export const FILTRO_SUCURSALES_INICIAL: Omit<FiltroSucursales, "pagina" | "q"> = {
  cliente: "",
  mall: "",
  region: "",
  comuna: "",
  gar: "",
  rem: "",
  plan: "",
  est: "activa",
};
