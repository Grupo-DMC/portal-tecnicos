// Piezas compartidas de Sucursales (panel-operacion.html › section[data-view="sucursales"] y [data-view="sucursal"]).

import { sinCliente } from "@/components/admin/clientes/comun";
import { normV } from "@/components/admin/usuarios/comun";

/**
 * suShort de la demo: el nombre sin el cliente delante y con comas
 * («100% Futbol · Volcom · Arauco Maipú» → «Volcom, Arauco Maipú»).
 */
export const corto = (nombre: string, fant: string) => sinCliente(nombre, fant).replace(/ · /g, ", ");

/** Para comparar nombres dentro de un cliente: sin cliente, sin tildes y sin el separador. */
export const claveNombre = (nombre: string, fant: string) => normV(corto(nombre, fant));

/** sfAutoName: la marca si no repite al cliente, y el mall. */
export const nombreConMall = (fant: string, marca: string | undefined, mall: string) =>
  [marca && marca !== fant ? marca : "", mall].filter(Boolean).join(", ");

const svg = (d: React.ReactNode, cls = "i") => (
  <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);

/** Los íconos de la demo que usa esta sección. */
export const ICS = {
  lineas: svg(<path d="M4 6h16M4 12h16M4 18h10" />),
  plus: svg(<path d="M12 5v14M5 12h14" />),
  filtros: svg(<path d="M4 6h16M7 12h10M10 18h4" />),
  lapiz: svg(<path d="M4 20h4L19 9l-4-4L4 16Z" />),
  ir: svg(<path d="m9 6 6 6-6 6" />, "i cl-go"),
  flecha: svg(<path d="m6 9 6 6 6-6" />),
  cal: svg(
    <>
      <rect x="4" y="5" width="16" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M4 10h16" />
    </>
  ),
  tienda: (
    <svg className="i" viewBox="0 0 24 24">
      <path d="M3 9.5 4.5 4h15L21 9.5M4 10v10h16V10M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9.5 20v-5h5v5" />
    </svg>
  ),
};
