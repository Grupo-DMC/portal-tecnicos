"use client";

// Los diálogos de Malls, compartidos por la lista y la ficha: #mMall, #mMallT2 y, desde este último,
// #mSuc con el mall puesto (sfAfter de la demo: al terminar vuelve a las tiendas sin perder lo pendiente).

import { useState } from "react";
import { useRouter } from "next/navigation";
import SucursalHoja from "@/components/admin/sucursales/SucursalHoja";
import type { Mall } from "@/lib/types";
import MallHoja from "./MallHoja";
import TiendasMallHoja, { ESTADO_TIENDAS_INICIAL, type EstadoTiendas, type TiendaLigera } from "./TiendasMallHoja";

export type DialogoMall = { tipo: "mall"; mall: Mall | null } | { tipo: "tiendas"; mall: Mall };

export default function MallDialogos({
  dialogo,
  onCerrar,
  aviso,
}: {
  dialogo: DialogoMall;
  onCerrar: () => void;
  aviso: (texto: string) => void;
}) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoTiendas>(ESTADO_TIENDAS_INICIAL);
  const [creadas, setCreadas] = useState<TiendaLigera[]>([]);
  /** Con un cliente (o null) se está creando una sucursal nueva en el mall. */
  const [nueva, setNueva] = useState<{ cliente: number | null } | null>(null);

  function listo(texto: string) {
    onCerrar();
    aviso(texto);
    router.refresh();
  }

  if (dialogo.tipo === "mall") {
    return <MallHoja mall={dialogo.mall} onCerrar={onCerrar} onGuardado={(t) => listo(t)} />;
  }
  if (nueva) {
    return (
      <SucursalHoja
        sucursal={null}
        clienteInicial={nueva.cliente}
        mallInicial={dialogo.mall.id}
        onCerrar={() => setNueva(null)}
        onGuardado={(texto, s) => {
          setCreadas((c) => [...c, s]);
          setNueva(null);
          aviso(texto);
          router.refresh();
        }}
      />
    );
  }
  return (
    <TiendasMallHoja
      mall={dialogo.mall}
      estado={estado}
      onEstado={setEstado}
      creadas={creadas}
      onNueva={(cliente) => setNueva({ cliente })}
      onCerrar={onCerrar}
      onGuardado={listo}
    />
  );
}
