import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { tiene } from "@/lib/permisos";
import { getVisitaCompletaPorFolio } from "@/lib/data/visitas";
import { tpVisita, ultimaVisitaLocal } from "@/lib/data/tecnico-panel";
import { participaEnVisita } from "@/lib/ui/estado";
import { hoyISO } from "@/lib/ui/fecha";
import PaginaVisita from "@/components/tecnico/PaginaVisita";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ folio: string }> }): Promise<Metadata> {
  return { title: decodeURIComponent((await params).folio) };
}

export default async function VisitaTecnicoPage({ params }: { params: Promise<{ folio: string }> }) {
  const folio = decodeURIComponent((await params).folio);
  const sesion = await getSesion();
  if (!sesion?.tecnico) redirect("/login");
  const v = await getVisitaCompletaPorFolio(folio);
  if (!v || !participaEnVisita(v, sesion.tecnico.id)) notFound();
  const hoy = hoyISO();
  const ultima = await ultimaVisitaLocal(v, sesion.tecnico.id);
  return (
    <PaginaVisita
      v={tpVisita(v, sesion.tecnico.id, hoy, sesion.permisos)}
      hoy={hoy}
      ultima={ultima}
      puedeEstado={tiene(sesion.permisos, "celular.estado")}
    />
  );
}
