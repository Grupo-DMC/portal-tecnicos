import { notFound } from "next/navigation";
import SinAcceso from "@/components/admin/SinAcceso";
import SucursalFicha, { type ContactoTienda } from "@/components/admin/sucursales/SucursalFicha";
import { contactosCandidatos } from "@/lib/data/contactos";
import { fichaDeSucursal, historialDeSucursal } from "@/lib/data/sucursales-ficha";
import { getCliente, getMall, getSucursal, listarMarcas } from "@/lib/data/maestros";
import { sesionCon, sesionConAlguno } from "@/lib/auth";
import { hoyISO } from "@/lib/ui/fecha";
import { contactosDeTienda } from "@/lib/ui/contactos";

export const dynamic = "force-dynamic";

export default async function SucursalFichaPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await sesionCon("sucursales.ver"))) return <SinAcceso />;
  const { id } = await params;
  const sucursalId = Number(id);
  if (!Number.isInteger(sucursalId) || sucursalId <= 0) notFound();

  const [verVisitas, verClientes, verContactos] = await Promise.all([
    sesionCon("visitas.ver").then(Boolean),
    sesionCon("clientes.ver").then(Boolean),
    sesionConAlguno(["clientes.ver", "sucursales.ver"]).then(Boolean),
  ]);
  const hoy = hoyISO();
  const [s, ficha, historial] = await Promise.all([
    getSucursal(sucursalId),
    verVisitas ? fichaDeSucursal(sucursalId, hoy) : Promise.resolve(null),
    verVisitas ? historialDeSucursal(sucursalId, { q: "", estado: "", anio: 0, pagina: 1 }) : Promise.resolve(null),
  ]);
  if (!s) notFound();
  const tienda = { id: s.id, clienteId: s.clienteId, marcaId: s.marcaId, region: s.region };
  const [cliente, mall, marcas, candidatos] = await Promise.all([
    getCliente(s.clienteId),
    s.mallId ? getMall(s.mallId) : Promise.resolve(undefined),
    listarMarcas({ clienteId: s.clienteId }),
    verContactos ? contactosCandidatos(tienda) : Promise.resolve(null),
  ]);
  if (!cliente) notFound();

  // Los propios de la tienda y los que hereda de su cliente, su marca o su región.
  const contactos: ContactoTienda[] | null = candidatos
    ? contactosDeTienda(candidatos, tienda).map((a) => ({
        contactoId: a.contacto.id,
        cargoId: a.cargo.id ?? 0,
        nombre: a.contacto.nombre,
        cargo: a.cargo.cargo,
        email: a.contacto.email,
        telefono: a.contacto.telefono,
        propio: !a.heredado,
        de:
          a.origen === "CLIENTE"
            ? "cliente"
            : a.origen === "MARCA"
              ? `marca ${marcas.find((m) => m.id === a.cargo.alcanceId)?.nombre ?? ""}`.trim()
              : a.origen === "REGION"
                ? `región ${a.cargo.alcanceTexto ?? ""}`.trim()
                : "",
      }))
    : null;

  return (
    <SucursalFicha
      sucursal={s}
      cliente={cliente}
      marca={marcas.find((m) => m.id === s.marcaId)?.nombre ?? ""}
      mall={mall?.nombre ?? null}
      ficha={ficha}
      historial={historial}
      contactos={contactos}
      hoy={hoy}
      verCliente={verClientes}
    />
  );
}
