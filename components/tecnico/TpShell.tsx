"use client";

// El marco del panel de técnico (panel-operacion.html › #tp): barra superior
// fija de 56 px, franja de admin, pestañas Inicio / Visitas / Cuenta (abajo en
// el celular, arriba desde 900 px), el aviso (toast) y el panel de detalle del
// acta, que se abre desde cualquier pantalla.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logoutAction } from "@/app/actions/auth";
import { useToast } from "@/components/ui/Toast";
import CambiarPanel from "@/components/ui/CambiarPanel";
import { prepararSalida } from "@/lib/ui/salir";
import { useUsuarioLocal } from "@/lib/ui/usuario-local";
import { Ic, plural, type Trazo } from "@/components/tecnico/comun";
import HojaDetalle from "@/components/tecnico/HojaDetalle";
import { borrarBorradoresActa } from "@/components/tecnico/acta/modelo";

interface Tp {
  aviso: (texto: string) => void;
  abrirDetalle: (folio: string) => void;
  salir: () => void;
}
const Ctx = createContext<Tp>({ aviso: () => {}, abrirDetalle: () => {}, salir: () => {} });
export const useTp = () => useContext(Ctx);

const TABS: [string, string, Trazo][] = [
  ["/tecnico", "Inicio", "home"],
  ["/tecnico/visitas", "Visitas", "list"],
  ["/tecnico/cuenta", "Cuenta", "user"],
];

/** Qué pantalla es: el nombre de la barra y a dónde vuelve la flecha. */
function pantalla(ruta: string): { sec: string; where: string; volver: string | null } {
  if (ruta === "/tecnico/visitas") return { sec: ruta, where: "Mis visitas", volver: null };
  if (ruta === "/tecnico/cuenta") return { sec: ruta, where: "Mi cuenta", volver: null };
  const m = ruta.match(/^\/tecnico\/visita\/([^/]+)(?:\/(acta|corregir))?\/?$/);
  if (m) {
    if (!m[2]) return { sec: "visit", where: "Visita", volver: "/tecnico/visitas" };
    return { sec: "form", where: m[2] === "corregir" ? "Editar acta" : "Formulario", volver: `/tecnico/visita/${m[1]}` };
  }
  return { sec: "/tecnico", where: "Inicio", volver: null };
}

let rutaAnterior: string | null = null;

export default function TpShell({
  atrasadas,
  puedePanel,
  children,
}: {
  atrasadas: number;
  puedePanel: boolean;
  children: ReactNode;
}) {
  const ruta = usePathname();
  const router = useRouter();
  const uid = useUsuarioLocal();
  const { toast, aviso } = useToast();
  const [detalle, setDetalle] = useState<string | null>(null);
  const [saliendo, setSaliendo] = useState(false);
  const { sec, where, volver } = pantalla(ruta);
  const vengoDelPanel = useRef(false);

  // La flecha vuelve atrás en el historial si se llegó desde el mismo panel (como la demo).
  useEffect(() => {
    vengoDelPanel.current = Boolean(rutaAnterior?.startsWith("/tecnico"));
    rutaAnterior = ruta;
  }, [ruta]);

  const abrirDetalle = useCallback((folio: string) => setDetalle(folio), []);
  const salir = useCallback(() => {
    if (saliendo || !prepararSalida(uid)) return;
    borrarBorradoresActa();
    setSaliendo(true);
    aviso("Cerraste la sesión del panel de técnico.");
    setTimeout(() => void logoutAction(), 700);
  }, [saliendo, uid, aviso]);
  const valor = useMemo(() => ({ aviso, abrirDetalle, salir }), [aviso, abrirDetalle, salir]);

  const tabs = (clase: string) => (
    <nav className={`tp-tabs ${clase}`} aria-label="Panel de técnico">
      {TABS.map(([h, l, ic]) => (
        <Link key={h} href={h} aria-current={sec === h ? "page" : undefined}>
          <Ic n={ic} />
          {l}
          {h === "/tecnico/visitas" && atrasadas ? (
            <span className="bd num" aria-label={plural(atrasadas, "atrasada", "atrasadas")}>
              {atrasadas}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );

  return (
    <Ctx.Provider value={valor}>
      <div className="dmc">
        <div className="tp" id="tp">
          <header className="tp-top">
            <div className="tp-top-in">
              {volver ? (
                <Link
                  className="tp-back"
                  id="tpBack"
                  href={volver}
                  aria-label="Volver"
                  onClick={(e) => {
                    if (!vengoDelPanel.current || window.history.length < 2) return;
                    e.preventDefault();
                    router.back();
                  }}
                >
                  <Ic n="back" />
                </Link>
              ) : null}
              <Link className="tp-brand" href="/tecnico" aria-label="Inicio del panel de técnico">
                <Image src="/DMC-logo.png" alt="Grupo DMC" width={56} height={24} priority style={{ height: 24, width: "auto" }} />
                <span id="tpWhere">{where}</span>
              </Link>
              {tabs("tp-tabs-top")}
              <div className="tp-top-act">
                <button className="tp-ic" type="button" aria-label="Cerrar sesión" disabled={saliendo} onClick={salir}>
                  <Ic n="out" />
                </button>
              </div>
            </div>
          </header>
          {puedePanel ? (
            <div className="tp-admin" id="tpAdmin">
              <div className="tp-admin-in">
                <span>
                  <i aria-hidden="true" />
                  Estás en el panel de técnico
                </span>
                <CambiarPanel desde="tecnico" destino="panel" variante="tp" />
              </div>
            </div>
          ) : null}
          <main className="tp-main" id="tpMain" tabIndex={-1}>
            {children}
          </main>
          {tabs("tp-tabs-bot")}
          <div className="toast" role="status" hidden={!toast}>
            {toast}
          </div>
        </div>
      </div>
      {detalle ? <HojaDetalle folio={detalle} onCerrar={() => setDetalle(null)} /> : null}
    </Ctx.Provider>
  );
}
