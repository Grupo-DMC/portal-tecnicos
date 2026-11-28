import ContactosLista from "@/components/admin/contactos/ContactosLista";
import SinAcceso from "@/components/admin/SinAcceso";
import { sesionConAlguno } from "@/lib/auth";
import { listarContactos } from "@/lib/data/contactos";

export const dynamic = "force-dynamic";

export default async function ContactosPage() {
  if (!(await sesionConAlguno(["clientes.ver", "sucursales.ver"]))) return <SinAcceso />;
  return <ContactosLista contactos={await listarContactos()} />;
}
