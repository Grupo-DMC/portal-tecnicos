import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { getVisitasPorTecnico } from "@/lib/data/visitas";
import { tpYo, visitasTp } from "@/lib/data/tecnico-panel";
import { hoyISO } from "@/lib/ui/fecha";
import Cuenta from "@/components/tecnico/Cuenta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi cuenta" };

export default async function CuentaTecnicoPage() {
  const sesion = await getSesion();
  if (!sesion?.tecnico) redirect("/login");
  const hoy = hoyISO();
  const visitas = visitasTp(await getVisitasPorTecnico(sesion.tecnico.id), sesion, hoy);
  return <Cuenta yo={tpYo(sesion.tecnico)} visitas={visitas} hoy={hoy} />;
}
