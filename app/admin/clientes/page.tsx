import ClientesView from "@/components/admin/clientes/ClientesView";
import { listarClientes } from "@/lib/data/maestros";
import { resumenDeClientes } from "@/lib/data/clientes-ficha";
import { versionesDeLogos } from "@/lib/data/cliente-logo";
import SinAcceso from "@/components/admin/SinAcceso";
import { sesionCon } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  if (!(await sesionCon("clientes.ver"))) return <SinAcceso />;
  // Los logos solo traen la marca de tiempo; la imagen la pide cada <img> a /api/cliente/logo.
  const [clientes, resumen, logos] = await Promise.all([listarClientes(), resumenDeClientes(), versionesDeLogos()]);
  return <ClientesView clientes={clientes} resumen={resumen} logos={logos} />;
}
