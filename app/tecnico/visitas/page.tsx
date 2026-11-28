import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { tiene } from "@/lib/permisos";
import { getVisitasPorTecnico } from "@/lib/data/visitas";
import { visitasTp } from "@/lib/data/tecnico-panel";
import { hoyISO } from "@/lib/ui/fecha";
import MisVisitas, { type FiltroTp } from "@/components/tecnico/MisVisitas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mis visitas" };

const FILTROS: FiltroTp[] = ["todas", "hoy", "curso", "atrasadas", "proximas"];

export default async function MisVisitasPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const sesion = await getSesion();
  if (!sesion?.tecnico) redirect("/login");
  const { f } = await searchParams;
  const hoy = hoyISO();
  const visitas = visitasTp(await getVisitasPorTecnico(sesion.tecnico.id), sesion, hoy);
  return (
    <MisVisitas
      key={f ?? "todas"}
      visitas={visitas}
      hoy={hoy}
      filtroInicial={FILTROS.includes(f as FiltroTp) ? (f as FiltroTp) : "todas"}
      puedeAgregar={tiene(sesion.permisos, "celular.crearVisita")}
    />
  );
}
