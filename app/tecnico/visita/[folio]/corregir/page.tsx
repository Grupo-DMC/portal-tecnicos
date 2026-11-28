import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSesion } from "@/lib/auth";
import { tiene } from "@/lib/permisos";
import { getVisitaCompletaPorFolio } from "@/lib/data/visitas";
import { tfChecklist, tfVisita } from "@/lib/data/tecnico-panel";
import { participaEnVisita } from "@/lib/ui/estado";
import Acta from "@/components/tecnico/acta/Acta";
import Vacio from "@/components/tecnico/Vacio";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ folio: string }> }): Promise<Metadata> {
  return { title: `Editar acta ${decodeURIComponent((await params).folio)}` };
}

/** Corregir el acta: solo quien la cerró, dentro del plazo (24 h). */
export default async function CorregirActaPage({ params }: { params: Promise<{ folio: string }> }) {
  const folio = decodeURIComponent((await params).folio);
  const sesion = await getSesion();
  if (!sesion?.tecnico) redirect("/login");
  const tec = sesion.tecnico;
  const v = await getVisitaCompletaPorFolio(folio);
  if (!v || !participaEnVisita(v, tec.id)) {
    return <Vacio titulo="No encontramos esa visita." href="/tecnico/visitas" enlace="Ir a mis visitas" />;
  }
  const volver = `/tecnico/visita/${encodeURIComponent(v.folio)}`;
  const puede =
    v.estado === "COMPLETADA" &&
    v.cerradaPorTecnicoId === tec.id &&
    Boolean(v.ejecucion?.editablePorTecnico) &&
    tiene(sesion.permisos, "celular.editarActa");
  if (!puede) {
    return (
      <Vacio
        titulo="Esta acta no se puede corregir desde el celular."
        texto="Se cerró hace más de un día o con el sistema anterior. Pide la corrección a coordinación."
        href={volver}
        enlace="Ir a la visita"
      />
    );
  }
  const ck = await tfChecklist(sesion.permisos);
  const tv = await tfVisita(v, ck, "corregir");
  return <Acta v={tv} ck={ck} modo="corregir" siguiente={null} />;
}
