import { redirect } from "next/navigation";
import CuentaView from "@/components/admin/CuentaView";
import type { DatosAvisosCuenta } from "@/components/admin/AvisosCuenta";
import { leerConfiguracion } from "@/lib/data/actividad";
import { leerCanales } from "@/lib/data/preferencias-canal";
import { avisosCorreoActivos } from "@/lib/correo/avisos-config";
import { datosCuenta, listaSesiones, sesionDelPanel } from "@/lib/cuenta-servidor";

export const dynamic = "force-dynamic";

/** Mi cuenta: lo que cada persona del panel edita de sí misma. No pide permiso de rol. */
export default async function CuentaPage() {
  const sesion = await sesionDelPanel();
  if (!sesion) redirect("/login");
  const [cuenta, sesiones] = await Promise.all([datosCuenta(sesion), listaSesiones(sesion)]);
  if (!cuenta) redirect("/login");

  // La sección «Avisos» existe solo con los avisos por correo encendidos (no está en la demo).
  let avisos: DatosAvisosCuenta | null = null;
  if (avisosCorreoActivos()) {
    const [config, canales] = await Promise.all([leerConfiguracion(sesion.usuario.id), leerCanales(sesion.usuario.id)]);
    avisos = { permisos: sesion.permisos, niveles: config.niveles, canales: canales.canales, ajustes: canales.ajustes, email: cuenta.email };
  }

  return <CuentaView inicial={cuenta} sesionesIniciales={sesiones} avisos={avisos} />;
}
