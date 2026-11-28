import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { getVisitasPorTecnico } from "@/lib/data/visitas";
import { tpYo, visitasTp } from "@/lib/data/tecnico-panel";
import { hoyISO } from "@/lib/ui/fecha";
import Inicio from "@/components/tecnico/Inicio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inicio" };

export default async function InicioTecnicoPage() {
  const sesion = await getSesion();
  if (!sesion?.tecnico) redirect("/login");
  const hoy = hoyISO();
  const visitas = visitasTp(await getVisitasPorTecnico(sesion.tecnico.id), sesion, hoy);
  return <Inicio yo={tpYo(sesion.tecnico)} visitas={visitas} hoy={hoy} />;
}
