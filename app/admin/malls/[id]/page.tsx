import { notFound } from "next/navigation";
import SinAcceso from "@/components/admin/SinAcceso";
import MallFicha from "@/components/admin/malls/MallFicha";
import { getMall } from "@/lib/data/maestros";
import { fichaDeMall, historialDeMall } from "@/lib/data/malls-ficha";
import { sesionCon } from "@/lib/auth";
import { hoyISO } from "@/lib/ui/fecha";

export const dynamic = "force-dynamic";

export default async function MallFichaPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await sesionCon("malls.ver"))) return <SinAcceso />;
  const { id } = await params;
  const mallId = Number(id);
  if (!Number.isInteger(mallId) || mallId <= 0) notFound();

  const verVisitas = Boolean(await sesionCon("visitas.ver"));
  const hoy = hoyISO();
  const [m, ficha, historial] = await Promise.all([
    getMall(mallId),
    verVisitas ? fichaDeMall(mallId, hoy) : Promise.resolve(null),
    verVisitas ? historialDeMall(mallId, { q: "", estado: "", clienteId: 0, pagina: 1 }) : Promise.resolve(null),
  ]);
  if (!m) notFound();
  return <MallFicha mall={m} ficha={ficha} historial={historial} hoy={hoy} />;
}
