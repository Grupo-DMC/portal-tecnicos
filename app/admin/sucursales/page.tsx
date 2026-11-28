import SucursalesView from "@/components/admin/sucursales/SucursalesView";
import { indicadoresDeSucursales, opcionesDeFiltroSucursales, paginaDeSucursales } from "@/lib/data/sucursales-ficha";
import { FILTRO_SUCURSALES_INICIAL } from "@/lib/ui/sucursales";
import SinAcceso from "@/components/admin/SinAcceso";
import { sesionCon } from "@/lib/auth";
import { hoyISO } from "@/lib/ui/fecha";

export const dynamic = "force-dynamic";

export default async function SucursalesPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  if (!(await sesionCon("sucursales.ver"))) return <SinAcceso />;
  const { cliente } = await searchParams;
  // «Ver sus sucursales» desde la ficha del cliente (suGoCliente): llega con el filtro Cliente puesto.
  const clienteInicial = /^\d+$/.test(cliente ?? "") ? String(cliente) : "";
  const hoy = hoyISO();
  const [pagina, indicadores, opciones] = await Promise.all([
    paginaDeSucursales({ ...FILTRO_SUCURSALES_INICIAL, cliente: clienteInicial, q: "", pagina: 1 }, hoy),
    indicadoresDeSucursales(hoy),
    opcionesDeFiltroSucursales(),
  ]);
  return <SucursalesView inicial={pagina} indicadores={indicadores} opciones={opciones} clienteInicial={clienteInicial} />;
}
