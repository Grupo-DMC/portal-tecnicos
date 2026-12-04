import { notFound } from "next/navigation";
import SinAcceso from "@/components/admin/SinAcceso";
import ClienteFicha, { type ContactoFicha } from "@/components/admin/clientes/ClienteFicha";
import { contactosDeCliente } from "@/lib/data/contactos";
import { versionDeLogo } from "@/lib/data/cliente-logo";
import { fichaDeCliente, historialDeCliente } from "@/lib/data/clientes-ficha";
import { getCliente, listarClientes, listarMarcas, listarSucursales } from "@/lib/data/maestros";
import { sesionCon, sesionConAlguno } from "@/lib/auth";
import { hoyISO } from "@/lib/ui/fecha";
import { cargosDeCliente } from "@/lib/ui/contactos";
import { telLocal } from "@/lib/ui/formato";

export const dynamic = "force-dynamic";

/** «+56 9 1234 5678» tal como se guardó; un «+56 9» sin dígitos es «sin teléfono». */
function telefonoVisible(guardado: string | null): string | null {
  const t = guardado?.trim() ?? "";
  if (!t) return null;
  return telLocal(t) === "" ? null : t;
}

export default async function ClienteFichaPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await sesionCon("clientes.ver"))) return <SinAcceso />;
  const { id } = await params;
  const clienteId = Number(id);
  if (!Number.isInteger(clienteId) || clienteId <= 0) notFound();

  const [verVisitas, verTiendas, verMarcas, verContactos, verProblemas] = await Promise.all([
    sesionCon("visitas.ver").then(Boolean),
    sesionCon("sucursales.ver").then(Boolean),
    sesionCon("marcas.ver").then(Boolean),
    sesionConAlguno(["clientes.ver", "sucursales.ver"]).then(Boolean),
    sesionCon("problemas.ver").then(Boolean),
  ]);
  const hoy = hoyISO();
  const [c, todos, marcas, tiendas, contactos, ficha, historial, logo] = await Promise.all([
    getCliente(clienteId),
    listarClientes(),
    listarMarcas({ clienteId }),
    listarSucursales({ clienteId }),
    verContactos ? contactosDeCliente(clienteId) : Promise.resolve(null),
    verVisitas ? fichaDeCliente(clienteId, hoy) : Promise.resolve(null),
    verVisitas ? historialDeCliente(clienteId, { q: "", estado: "", pagina: 1 }) : Promise.resolve(null),
    versionDeLogo(clienteId),
  ]);
  if (!c) notFound();

  const sucursalesPorMarca: Record<number, number> = {};
  for (const s of tiendas) sucursalesPorMarca[s.marcaId] = (sucursalesPorMarca[s.marcaId] ?? 0) + 1;

  // Los contactos del cliente: los de la empresa y los de sus marcas, una fila por persona.
  // Los de cada tienda viven en la ficha de la sucursal.
  const idsMarcas = new Set(marcas.map((m) => m.id));
  const filas: ContactoFicha[] | null = contactos
    ? contactos
        .map((ct) => {
          const cargos = cargosDeCliente(ct, c.id, idsMarcas);
          if (!cargos.length) return null;
          const deMarca = cargos.find((g) => g.alcanceTipo === "MARCA");
          const marca = deMarca ? marcas.find((m) => m.id === deMarca.alcanceId)?.nombre : undefined;
          return {
            id: ct.id,
            nombre: ct.nombre,
            cargo: cargos.map((g) => g.cargo.trim()).filter(Boolean).join(", "),
            marca: marca && marca !== c.nombreFantasia ? marca : null,
            email: ct.email,
            telefono: telefonoVisible(ct.telefono),
            recibeActas: Boolean(ct.recibeActas),
          };
        })
        .filter((x): x is ContactoFicha => x !== null)
    : null;

  return (
    <ClienteFicha
      cliente={c}
      ficha={ficha}
      historial={historial}
      marcas={marcas}
      sucursalesPorMarca={sucursalesPorMarca}
      contactos={filas}
      otros={todos.map((x) => ({ id: x.id, rut: x.rut, nombreFantasia: x.nombreFantasia }))}
      hoy={hoy}
      ver={{ tiendas: verTiendas, marcas: verMarcas, problemas: verProblemas }}
      logo={logo}
    />
  );
}
