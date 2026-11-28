import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { getVisitaCompletaPorFolio, getVisitasPorTecnico } from "@/lib/data/visitas";
import { tfChecklist, tfVisita, visitasTp } from "@/lib/data/tecnico-panel";
import { tomarReserva } from "@/lib/data/reservas";
import { participaEnVisita } from "@/lib/ui/estado";
import { hoyISO } from "@/lib/ui/fecha";
import Acta from "@/components/tecnico/acta/Acta";
import Vacio from "@/components/tecnico/Vacio";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ folio: string }> }): Promise<Metadata> {
  return { title: `Formulario ${decodeURIComponent((await params).folio)}` };
}

export default async function ActaPage({ params }: { params: Promise<{ folio: string }> }) {
  const folio = decodeURIComponent((await params).folio);
  const sesion = await getSesion();
  if (!sesion?.tecnico) redirect("/login");
  const tec = sesion.tecnico;
  const v = await getVisitaCompletaPorFolio(folio);
  if (!v || !participaEnVisita(v, tec.id)) {
    return <Vacio titulo="No encontramos esa visita." href="/tecnico/visitas" enlace="Ir a mis visitas" />;
  }
  const volver = `/tecnico/visita/${encodeURIComponent(v.folio)}`;
  if (v.estado !== "EN_CURSO") {
    return v.estado === "COMPLETADA" ? (
      <Vacio titulo="Esta visita ya está cerrada." texto="Si hay que cambiar algo, usa «Corregir el acta» desde la visita." href={volver} enlace="Ir a la visita" />
    ) : (
      <Vacio titulo="Primero inicia la visita." texto="Al iniciarla se registra la hora y se abre el formulario." href={volver} enlace="Ir a la visita" />
    );
  }
  // El acta la llena quien inició la visita; abrirla renueva su reserva.
  const otro = v.tomadaPorTecnicoId !== null && v.tomadaPorTecnicoId !== tec.id;
  const reserva = otro ? null : await tomarReserva(v.folio, { usuarioId: sesion.usuario.id, tecnicoId: tec.id });
  if (otro || (reserva && !reserva.ok)) {
    const quien = v.tomadaPorTecnicoId === v.tecnicoId ? v.tecnico?.nombreCompleto : v.tecnicoAyudante?.nombreCompleto;
    return <Vacio titulo={`Esta acta la llena ${quien ?? "el otro técnico"}.`} texto="Tú vas de ayudante." href={volver} enlace="Ir a la visita" />;
  }

  const hoy = hoyISO();
  const ck = await tfChecklist(sesion.permisos);
  const [tv, mias] = await Promise.all([tfVisita(v, ck, "nuevo"), getVisitasPorTecnico(tec.id)]);
  const sig = visitasTp(mias, sesion, hoy)
    .filter((x) => x.folio !== v.folio && !x.soyAyudante && x.estado === "programada" && x.fecha <= hoy)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || "99").localeCompare(b.hora || "99"))[0];
  return <Acta v={tv} ck={ck} modo="nuevo" siguiente={sig ? { folio: sig.folio, hora: sig.hora, sucursal: sig.sucursal } : null} />;
}
