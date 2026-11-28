import MallsView from "@/components/admin/malls/MallsView";
import { listarMalls } from "@/lib/data/maestros";
import { visitasPorMall } from "@/lib/data/malls-ficha";
import SinAcceso from "@/components/admin/SinAcceso";
import { sesionCon } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function MallsPage() {
  if (!(await sesionCon("malls.ver"))) return <SinAcceso />;
  const [malls, visitas] = await Promise.all([listarMalls(), visitasPorMall()]);
  return <MallsView malls={malls} visitas={visitas} />;
}
