import ClientesView from "@/components/admin/clientes/ClientesView";
import { listarClientes } from "@/lib/data/maestros";
import { resumenDeClientes } from "@/lib/data/clientes-ficha";
import SinAcceso from "@/components/admin/SinAcceso";
import { sesionCon } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  if (!(await sesionCon("clientes.ver"))) return <SinAcceso />;
  const [clientes, resumen] = await Promise.all([listarClientes(), resumenDeClientes()]);
  return <ClientesView clientes={clientes} resumen={resumen} />;
}
