"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CapaFlotante, useCerrarFlotante, useFlotante } from "@/components/ui/Flotante";
import { dmyAIso, hoyISO, isoADmy, sumarDias } from "@/lib/ui/fecha";

/*
 * Selector de fechas del sistema (porta RangoFechas.jsx de sys_clientes, con la forma pedida para técnicos):
 * ventana de dos columnas, atajos a la izquierda (solo en modo `range`) y calendario a la derecha;
 * extremos en cuadrados morados, franja lila entre ellos, hoy con borde, días fuera de rango
 * desactivados y un punto bajo los días con visitas. Pie con el período en texto, Limpiar y Aplicar.
 * En el celular (≤640 px) se abre como panel inferior. Recibe y devuelve fechas 'dd-mm-aaaa'.
 *
 * El modo `dias` es el de agendar una visita: el mismo calendario, con uno o dos días. Un día y
 * Aplicar es ese día (`hasta` vacío); dos días son el período entre ambos, en el orden que sea;
 * el mismo día dos veces es un solo día; con la elección ya completa, el clic siguiente parte de
 * nuevo. Sin máximo y con atajos hacia adelante.
 */

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["L", "M", "M", "J", "V", "S", "D"];

interface Comun {
  id?: string;
  /** Nombre accesible del campo (si no hay <label htmlFor>). */
  etiqueta?: string;
  placeholder?: string;
  /** Primer día elegible, 'dd-mm-aaaa'. Ej.: hoy para Reagendar o Nueva visita. */
  minimo?: string;
  /** Último día elegible, 'dd-mm-aaaa'. En modo `range` vale hoy si no se indica; `null` lo quita. */
  maximo?: string | null;
  invalido?: boolean;
  deshabilitado?: boolean;
  /** Marca los días con visitas (consulta /api/visitas/actividad, una vez por mes). */
  actividad?: boolean;
  className?: string;
  "aria-describedby"?: string;
  /** Lo mismo que `minimo`, en 'AAAA-MM-DD'. */
  minDate?: string;
  /** Lo mismo que `maximo`, en 'AAAA-MM-DD'; `null` lo quita. */
  maxDate?: string | null;
}
export type DatePickerProps =
  | (Comun & { modo: "range"; desde: string; hasta: string; onChange: (desde: string, hasta: string) => void })
  | (Comun & {
      /** Uno o dos días: la fecha de una visita, con o sin margen. */
      modo: "dias";
      /** El día, o el primero del período. */
      desde: string;
      /** El último día del período; vacío = un solo día. */
      hasta: string;
      /** `hasta` llega vacío cuando se eligió un solo día. */
      onChange: (desde: string, hasta: string) => void;
    })
  | (Comun & {
      modo: "single";
      valor: string;
      onChange: (valor: string) => void;
      /**
       * «demo»: el selector del panel de técnico (panel-operacion.html › dp*):
       * campo «Mié 25 nov 2026», atajos Hoy / Mañana / Pasado mañana / Próximo
       * lunes y la ventana bajo el campo. Va dentro de su `.fr`.
       */
      variante?: "demo";
      /** Id del rótulo del campo (aria-labelledby). */
      rotuloId?: string;
    });

/* ---------- fechas en ISO ---------- */
const partes = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const isoDe = (a: number, m: number, d: number) => `${a}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const diasDelMes = (a: number, m: number) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
const finDeMes = (a: number, m: number) => isoDe(a, m, diasDelMes(a, m));
const corta = (iso: string, conAnio: boolean) => {
  const [a, m, d] = partes(iso);
  return `${d} ${MESES[m - 1].slice(0, 3)}${conAnio ? ` ${a}` : ""}`;
};
const larga = (iso: string) => {
  const [a, m, d] = partes(iso);
  return `${d} de ${MESES[m - 1]} de ${a}`;
};
const diaSemana = (iso: string) => {
  const [a, m, d] = partes(iso);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
};
/** El lunes que viene (si hoy es lunes, el de la semana siguiente). */
const proximoLunes = (iso: string) => sumarDias(iso, (8 - diaSemana(iso)) % 7 || 7);

/** «12 nov – 19 nov 2026», «19 nov 2026», o «» si no hay fechas. */
export function textoPeriodo(desdeIso: string, hastaIso: string): string {
  if (!desdeIso && !hastaIso) return "";
  if (desdeIso && hastaIso) {
    if (desdeIso === hastaIso) return corta(desdeIso, true);
    return `${corta(desdeIso, desdeIso.slice(0, 4) !== hastaIso.slice(0, 4))} – ${corta(hastaIso, true)}`;
  }
  return desdeIso ? `Desde ${corta(desdeIso, true)}` : `Hasta ${corta(hastaIso, true)}`;
}

interface Atajo {
  id: string;
  label: string;
  rango: (hoy: string) => [string, string];
}
export const ATAJOS: Atajo[] = [
  { id: "hoy", label: "Hoy", rango: (h) => [h, h] },
  { id: "7d", label: "Últimos 7 días", rango: (h) => [sumarDias(h, -6), h] },
  { id: "30d", label: "Últimos 30 días", rango: (h) => [sumarDias(h, -29), h] },
  { id: "mes", label: "Este mes", rango: (h) => [`${h.slice(0, 7)}-01`, h] },
  {
    id: "mes-anterior",
    label: "Mes anterior",
    rango: (h) => {
      const [a, m] = partes(h);
      const pa = m === 1 ? a - 1 : a, pm = m === 1 ? 11 : m - 2;
      return [isoDe(pa, pm, 1), finDeMes(pa, pm)];
    },
  },
  { id: "anio", label: "Este año", rango: (h) => [`${h.slice(0, 4)}-01-01`, h] },
  { id: "anio-anterior", label: "Año anterior", rango: (h) => [`${Number(h.slice(0, 4)) - 1}-01-01`, `${Number(h.slice(0, 4)) - 1}-12-31`] },
];

/** Los de agendar (modo `dias`): miran hacia adelante. */
const ATAJOS_ADELANTE: Atajo[] = [
  { id: "hoy", label: "Hoy", rango: (h) => [h, h] },
  { id: "manana", label: "Mañana", rango: (h) => [sumarDias(h, 1), sumarDias(h, 1)] },
  { id: "lunes", label: "Próximo lunes", rango: (h) => [proximoLunes(h), proximoLunes(h)] },
  { id: "semana", label: "Próxima semana", rango: (h) => [proximoLunes(h), sumarDias(proximoLunes(h), 4)] },
];

/* Días con visitas: uno por mes y por sesión de la página. */
const cacheActividad = new Map<string, Promise<Record<string, number>>>();
/** Olvida los días con visitas ya leídos (tras agendar, o entre pruebas). */
export function olvidarActividad(): void {
  cacheActividad.clear();
}
function actividadDe(mes: string): Promise<Record<string, number>> {
  let p = cacheActividad.get(mes);
  if (!p) {
    p = fetch(`/api/visitas/actividad?mes=${mes}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : { dias: {} }))
      .then((j: { dias?: Record<string, number> }) => j.dias ?? {})
      .catch(() => ({}));
    cacheActividad.set(mes, p);
  }
  return p;
}

function Icono({ d }: { d: string }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function DatePicker(props: DatePickerProps) {
  if (props.modo === "single" && props.variante === "demo") return <SelectorDemo {...props} />;
  return <DatePickerPanel {...props} />;
}

function DatePickerPanel(props: DatePickerProps) {
  const { modo, etiqueta, placeholder, invalido, deshabilitado, actividad = true, className } = props;
  const rango = modo === "range";
  const periodo = modo === "dias";
  /** Los dos modos que pueden marcar dos extremos. */
  const dosExtremos = rango || periodo;
  const atajos = rango ? ATAJOS : periodo ? ATAJOS_ADELANTE : null;
  const hoy = hoyISO();
  const min = props.minDate ?? (props.minimo ? dmyAIso(props.minimo) : "");
  const max =
    props.maxDate !== undefined
      ? props.maxDate ?? ""
      : props.maximo === null
        ? ""
        : props.maximo
          ? dmyAIso(props.maximo)
          : rango
            ? hoy
            : "";
  const valorDesde = props.modo === "single" ? dmyAIso(props.valor) : dmyAIso(props.desde);
  const valorHasta = props.modo === "single" ? "" : dmyAIso(props.hasta);

  const idBase = useId();
  const idCampo = props.id ?? `dp-${idBase}`;
  const idAyuda = `dp-ayuda-${idBase}`;
  const campo = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [celular, setCelular] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [borrador, setBorrador] = useState<{ desde: string; hasta: string }>({ desde: "", hasta: "" });
  const [hover, setHover] = useState("");
  const [foco, setFoco] = useState(hoy);
  const [vista, setVista] = useState(() => {
    const [a, m] = partes(valorDesde || hoy);
    return { a, m: m - 1 };
  });
  const [dias, setDias] = useState<Record<string, number>>({});

  const fuera = useCallback((iso: string) => (min && iso < min) || (max && iso > max), [min, max]);

  const abrir = () => {
    if (deshabilitado) return;
    const base = valorDesde || (max && hoy > max ? max : min && hoy < min ? min : hoy);
    const [a, m] = partes(base);
    setVista({ a, m: m - 1 });
    // En `dias`, lo que ya trae el campo es una elección completa: el primer clic la reemplaza.
    setBorrador({ desde: valorDesde, hasta: periodo ? valorHasta || valorDesde : valorHasta });
    setFoco(base);
    setHover("");
    setAbierto(true);
  };
  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false);
    if (devolverFoco) campo.current?.focus();
  }, []);

  // Posición: bajo el campo (o encima si no cabe); en el celular, panel inferior.
  useLayoutEffect(() => {
    if (!abierto) return;
    const ubicar = () => {
      const esCelular = window.matchMedia("(max-width: 640px)").matches;
      setCelular(esCelular);
      const c = campo.current?.getBoundingClientRect();
      const p = pop.current?.getBoundingClientRect();
      if (!c || !p || esCelular) return setPos(null);
      let top = c.bottom + 6;
      if (top + p.height > window.innerHeight - 8 && c.top - 6 - p.height > 8) top = c.top - 6 - p.height;
      const left = Math.max(8, Math.min(c.left, window.innerWidth - p.width - 8));
      setPos({ top, left });
    };
    ubicar();
    window.addEventListener("resize", ubicar);
    window.addEventListener("scroll", ubicar, true);
    return () => {
      window.removeEventListener("resize", ubicar);
      window.removeEventListener("scroll", ubicar, true);
    };
  }, [abierto]);

  // Clic fuera cierra (sin aplicar).
  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !campo.current?.contains(t)) cerrar(false);
    };
    document.addEventListener("pointerdown", alPulsar);
    return () => document.removeEventListener("pointerdown", alPulsar);
  }, [abierto, cerrar]);

  // Puntos de actividad del mes visible.
  const mesVisible = `${vista.a}-${String(vista.m + 1).padStart(2, "0")}`;
  useEffect(() => {
    if (!abierto || !actividad) return;
    let vivo = true;
    void actividadDe(mesVisible).then((d) => vivo && setDias(d));
    return () => {
      vivo = false;
    };
  }, [abierto, actividad, mesVisible]);

  // El foco sigue al día activo dentro de la grilla (también cuando la ventana termina de ubicarse).
  useEffect(() => {
    if (!abierto) return;
    const b = pop.current?.querySelector<HTMLButtonElement>(`[data-dia="${foco}"]`);
    b?.focus({ preventScroll: true });
  }, [abierto, foco, vista, pos, celular]);

  // Esc cierra aunque el foco no haya entrado todavía a la ventana.
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      cerrar();
    };
    document.addEventListener("keydown", alTeclear, true);
    return () => document.removeEventListener("keydown", alTeclear, true);
  }, [abierto, cerrar]);

  const elegir = (iso: string) => {
    if (fuera(iso)) return;
    setFoco(iso);
    if (!dosExtremos) return setBorrador({ desde: iso, hasta: "" });
    setHover("");
    setBorrador((b) => {
      if (!b.desde || b.hasta) return { desde: iso, hasta: "" };
      if (iso >= b.desde) return { desde: b.desde, hasta: iso };
      // El segundo cae antes del primero: el filtro vuelve a empezar; al agendar se ordenan.
      return periodo ? { desde: iso, hasta: b.desde } : { desde: iso, hasta: "" };
    });
  };
  const aplicar = () => {
    if (props.modo === "range") {
      const d = borrador.desde, h = borrador.hasta || borrador.desde;
      props.onChange(isoADmy(d), isoADmy(h));
    } else if (props.modo === "dias") {
      props.onChange(isoADmy(borrador.desde), borrador.hasta > borrador.desde ? isoADmy(borrador.hasta) : "");
    } else props.onChange(isoADmy(borrador.desde));
    cerrar();
  };
  const usarAtajo = (a: Atajo) => {
    let [d, h] = a.rango(hoy);
    if (max && h > max) h = max;
    if (min && d < min) d = min;
    setBorrador({ desde: d, hasta: h });
    const [y, m] = partes(d);
    setVista({ a: y, m: m - 1 });
    setFoco(d);
  };
  const mover = (n: number) =>
    setVista(({ a, m }) => {
      const t = m + n;
      return { a: a + Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });

  /** El Tab da la vuelta dentro de la ventana y no llega a la hoja que contiene el campo. */
  const retenerTab = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const f = [...(pop.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])].filter((b) => !b.disabled && b.tabIndex !== -1);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLButtonElement);
    if (e.shiftKey ? i === 0 : i === f.length - 1) {
      e.preventDefault();
      f[e.shiftKey ? f.length - 1 : 0].focus();
    }
  };
  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    if (periodo && e.key === "Tab") return retenerTab(e);
    const paso = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const enGrilla = (e.target as HTMLElement).dataset?.dia;
    if (paso && enGrilla) {
      e.preventDefault();
      const n = sumarDias(foco, paso);
      // Al agendar, las flechas no entran en los días que no se pueden elegir.
      if (periodo && fuera(n)) return;
      setFoco(n);
      const [a, m] = partes(n);
      if (a !== vista.a || m - 1 !== vista.m) setVista({ a, m: m - 1 });
      if (dosExtremos && borrador.desde && !borrador.hasta) setHover(n);
    }
    if ((e.key === "PageUp" || e.key === "PageDown") && enGrilla) {
      e.preventDefault();
      mover(e.key === "PageUp" ? -1 : 1);
    }
  };

  const celdas = useMemo(() => {
    const primero = new Date(Date.UTC(vista.a, vista.m, 1)).getUTCDay();
    const hueco = (primero + 6) % 7;
    return [...Array<null>(hueco).fill(null), ...Array.from({ length: diasDelMes(vista.a, vista.m) }, (_, i) => isoDe(vista.a, vista.m, i + 1))];
  }, [vista]);

  const eligiendoFin = dosExtremos && !!borrador.desde && !borrador.hasta;
  // Los extremos que se ven: los elegidos o, mientras falta el segundo, los que dejaría el puntero.
  let iniVisible = borrador.desde;
  let finVisible = borrador.hasta;
  if (eligiendoFin && hover) {
    if (hover >= borrador.desde) finVisible = hover;
    else if (periodo) [iniVisible, finVisible] = [hover, borrador.desde];
  }
  const atajoActivo = atajos?.find((a) => {
    const [d, h] = a.rango(hoy);
    return d === borrador.desde && (max && h > max ? max : h) === borrador.hasta;
  })?.id;
  const sigDesactivado = !!max && isoDe(vista.m === 11 ? vista.a + 1 : vista.a, (vista.m + 1) % 12, 1) > max;
  const antDesactivado = !!min && finDeMes(vista.m === 0 ? vista.a - 1 : vista.a, (vista.m + 11) % 12) < min;
  /** En `dias` un solo día es un período que empieza y termina en él: nunca «Desde …». */
  const textoDe = (d: string, h: string) =>
    rango ? textoPeriodo(d, h) : !d ? "" : periodo ? textoPeriodo(d, h || d) : corta(d, true);
  const texto = textoDe(valorDesde, valorHasta);
  const textoBorrador = textoDe(borrador.desde, borrador.hasta);
  const porDefecto = rango ? "Todas las fechas" : periodo ? "Elige uno o dos días" : "dd-mm-aaaa";

  // Si cambia el foco a un día que el borrador no tiene, la grilla igual debe mostrarlo.
  useEffect(() => {
    if (!abierto) setHover("");
  }, [abierto]);

  return (
    <>
      <button
        ref={campo}
        id={idCampo}
        type="button"
        className={`input dp-campo${texto ? "" : " vacio"}${className ? ` ${className}` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        data-invalido={invalido || undefined}
        aria-label={etiqueta ? `${etiqueta}${texto ? `: ${texto}` : ""}` : undefined}
        aria-describedby={props["aria-describedby"]}
        disabled={deshabilitado}
        onClick={() => (abierto ? cerrar(false) : abrir())}
      >
        <span>{texto || placeholder || porDefecto}</span>
        <Icono d="M7 3v4M17 3v4M4 9h16M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
      </button>
      {abierto && typeof document !== "undefined"
        ? createPortal(
            <div className="dmc dp-capa">
              {celular ? <div className="dp-scrim" onClick={() => cerrar(false)} /> : null}
              <div
                ref={pop}
                role="dialog"
                aria-modal={celular || undefined}
                aria-label={etiqueta ?? (rango ? "Elegir período" : "Elegir fecha")}
                aria-describedby={periodo ? idAyuda : undefined}
                className={`dp-pop${atajos ? " con-atajos" : ""}${celular ? " celular" : ""}`}
                style={pos ? { top: pos.top, left: pos.left } : celular ? undefined : { visibility: "hidden", top: 0, left: 0 }}
                onKeyDown={alTeclear}
              >
                {atajos ? (
                  <div className="dp-atajos" role="group" aria-label="Atajos">
                    {atajos.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className={a.id === "mes" || a.id === "anio" || a.id === "semana" ? "dp-grupo" : undefined}
                        aria-pressed={atajoActivo === a.id}
                        disabled={periodo && a.rango(hoy).some((d) => fuera(d))}
                        onClick={() => usarAtajo(a)}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="dp-cal" onMouseLeave={() => setHover("")}>
                  <div className="dp-head">
                    <button type="button" className="dp-nav" aria-label="Ver mes anterior" disabled={antDesactivado} onClick={() => mover(-1)}>
                      <Icono d="m15 6-6 6 6 6" />
                    </button>
                    <span className="dp-mes" aria-live="polite">
                      {MESES[vista.m][0].toUpperCase() + MESES[vista.m].slice(1)} {vista.a}
                    </span>
                    <button type="button" className="dp-nav" aria-label="Ver mes siguiente" disabled={sigDesactivado} onClick={() => mover(1)}>
                      <Icono d="m9 6 6 6-6 6" />
                    </button>
                  </div>
                  <div className={`dp-grid${iniVisible && finVisible ? " con-rango" : ""}`} role="group" aria-label={rango ? "Días del período" : "Días"}>
                    {DIAS.map((d, i) => (
                      <span key={i} className="dp-dow" aria-hidden="true">
                        {d}
                      </span>
                    ))}
                    {celdas.map((iso, i) => {
                      if (!iso) return <span key={`h${i}`} />;
                      const ini = iso === iniVisible;
                      const fin = !!finVisible && iso === finVisible;
                      const dentro = !!iniVisible && !!finVisible && iso > iniVisible && iso < finVisible;
                      // En `dias`, un día solo no es «inicio» ni «término» de nada.
                      const unoSolo = periodo && (!finVisible || finVisible === iniVisible);
                      const extremo = unoSolo ? "" : ini && dosExtremos ? ", inicio" : fin ? ", término" : "";
                      const off = !!fuera(iso);
                      const n = dias[iso] ?? 0;
                      const cls = ["dp-dia", ini && "es-ini", fin && "es-fin", dentro && "es-dentro", ini && (fin || !finVisible) && "es-uno", iso === hoy && "es-hoy", n > 0 && "con-visitas"]
                        .filter(Boolean)
                        .join(" ");
                      return (
                        <button
                          key={iso}
                          type="button"
                          data-dia={iso}
                          className={cls}
                          disabled={off}
                          tabIndex={iso === foco ? 0 : -1}
                          aria-pressed={ini || fin}
                          aria-current={iso === hoy ? "date" : undefined}
                          aria-label={`${larga(iso)}${n ? `, ${n} ${n === 1 ? "visita" : "visitas"}` : ""}${extremo}`}
                          onMouseEnter={() => eligiendoFin && setHover(iso)}
                          onClick={() => elegir(iso)}
                        >
                          {Number(iso.slice(8))}
                        </button>
                      );
                    })}
                  </div>
                  {periodo ? (
                    <p className="dp-ayuda" id={idAyuda}>
                      {eligiendoFin ? "Aplica para ese día solo, o elige otro para un período." : "Elige un día, o dos para un período."}
                    </p>
                  ) : null}
                </div>
                <div className="dp-pie">
                  <span className="dp-sel" aria-live="polite">
                    {textoBorrador || (rango ? "Todas las fechas" : "Sin fecha")}
                  </span>
                  <span className="dp-botones">
                    <button type="button" className="btn-out sm" onClick={() => setBorrador({ desde: "", hasta: "" })}>
                      Limpiar
                    </button>
                    <button type="button" className="btn-pri sm" onClick={aplicar}>
                      Aplicar
                    </button>
                  </span>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}

/* ---------- Selector de la demo (panel de técnico) ---------- */

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const may = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** «Miércoles 25 de noviembre» (dpTxt de la demo). */
const textoDia = (iso: string) => {
  const [, m, d] = partes(iso);
  return may(`${DIAS_SEMANA[diaSemana(iso)]} ${d} de ${MESES[m - 1]}`);
};
/** «Mié 25 nov 2026» (dpSync de la demo). */
const textoCampo = (iso: string) => {
  const [a, m, d] = partes(iso);
  return `${may(DIAS_SEMANA[diaSemana(iso)].slice(0, 3))} ${d} ${MESES[m - 1].slice(0, 3)} ${a}`;
};

function SelectorDemo(props: Extract<DatePickerProps, { modo: "single" }>) {
  const { invalido, deshabilitado, actividad = true } = props;
  const hoy = hoyISO();
  const min = props.minDate ?? (props.minimo ? dmyAIso(props.minimo) : "");
  const max = props.maxDate ?? (props.maximo ? dmyAIso(props.maximo) : "");
  const valor = props.valor ? dmyAIso(props.valor) : "";
  const campo = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [sel, setSel] = useState("");
  const [foco, setFoco] = useState(hoy);
  const [pedidoFoco, setPedidoFoco] = useState(0);
  const [mes, setMes] = useState(() => {
    const [a, m] = partes(valor || hoy);
    return { a, m: m - 1 };
  });
  const [dias, setDias] = useState<Record<string, number>>({});
  const fuera = (iso: string) => Boolean((min && iso < min) || (max && iso > max));

  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false);
    if (devolverFoco) campo.current?.focus();
  }, []);
  const abrir = () => {
    if (deshabilitado) return;
    const base = valor || hoy;
    const [a, m] = partes(base);
    setMes({ a, m: m - 1 });
    setSel(valor);
    setFoco(base);
    setAbierto(true);
    setPedidoFoco((n) => n + 1);
  };

  // La ventana va en una capa flotante (components/ui/Flotante): bajo el campo, o
  // encima si no cabe, sin quedar recortada por la hoja que la contiene.
  const estiloPop = useFlotante(abierto, campo, pop, { separacion: 6, anchoDelDisparador: false, anchoMaximo: null });
  // Clic fuera: cierra sin aplicar y sin mover el foco. Esc cierra solo el selector, no la hoja.
  useCerrarFlotante(abierto, (porTecla) => cerrar(porTecla), [pop, campo]);

  const mesVisible = `${mes.a}-${String(mes.m + 1).padStart(2, "0")}`;
  useEffect(() => {
    if (!abierto || !actividad) return;
    let vivo = true;
    void actividadDe(mesVisible).then((d) => vivo && setDias(d));
    return () => {
      vivo = false;
    };
  }, [abierto, actividad, mesVisible]);

  // El foco sigue al día activo cuando lo pide el teclado, un atajo o un día.
  useEffect(() => {
    if (!abierto || !pedidoFoco) return;
    pop.current?.querySelector<HTMLButtonElement>(`[data-dpd="${foco}"]:not(:disabled)`)?.focus();
  }, [abierto, foco, mes, pedidoFoco]);

  const irA = (iso: string) => {
    setFoco(iso);
    const [a, m] = partes(iso);
    if (a !== mes.a || m - 1 !== mes.m) setMes({ a, m: m - 1 });
    setPedidoFoco((n) => n + 1);
  };
  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = (e.target as HTMLElement).dataset?.dpd;
    if (!d) return;
    const paso = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    if (!paso) return;
    e.preventDefault();
    const n = sumarDias(d, paso);
    if (fuera(n)) return;
    irA(n);
  };
  const aplicar = () => {
    props.onChange(sel ? isoADmy(sel) : "");
    cerrar();
  };

  const lunes = proximoLunes(hoy);
  const atajos: [string, string][] = [
    ["Hoy", hoy],
    ["Mañana", sumarDias(hoy, 1)],
    ["Pasado mañana", sumarDias(hoy, 2)],
    ["Próximo lunes", lunes],
  ];
  const hueco = (new Date(Date.UTC(mes.a, mes.m, 1)).getUTCDay() + 6) % 7;
  const total = diasDelMes(mes.a, mes.m);
  const antOff = Boolean(min) && finDeMes(mes.m === 0 ? mes.a - 1 : mes.a, (mes.m + 11) % 12) < min;
  const sigOff = Boolean(max) && isoDe(mes.m === 11 ? mes.a + 1 : mes.a, (mes.m + 1) % 12, 1) > max;

  return (
    <>
      <button
        ref={campo}
        id={props.id}
        type="button"
        className={`input dp-field${valor ? "" : " empty"}`}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-labelledby={props.rotuloId}
        aria-label={props.rotuloId ? undefined : props.etiqueta}
        data-invalido={invalido || undefined}
        aria-describedby={props["aria-describedby"]}
        disabled={deshabilitado}
        onClick={() => (abierto ? cerrar() : abrir())}
      >
        <span>{valor ? textoCampo(valor) : (props.placeholder ?? "Elige la fecha")}</span>
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="5" width="16" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M4 10h16" />
        </svg>
      </button>
      {abierto ? (
        <CapaFlotante>
        <div ref={pop} className="dp-pop tp-dpop" style={estiloPop} role="dialog" aria-label="Elegir fecha" onKeyDown={alTeclear}>
          <div className="dp-pre" role="group" aria-label="Atajos">
            {atajos.map(([l, iso]) => (
              <button
                key={l}
                type="button"
                aria-pressed={iso === sel}
                disabled={fuera(iso)}
                onClick={() => {
                  setSel(iso);
                  irA(iso);
                }}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="dp-mh">
            <button
              type="button"
              className="dp-nav"
              aria-label="Mes anterior"
              disabled={antOff}
              onClick={() => setMes(({ a, m }) => (m === 0 ? { a: a - 1, m: 11 } : { a, m: m - 1 }))}
            >
              ‹
            </button>
            <b>
              {may(MESES[mes.m])} {mes.a}
            </b>
            <button
              type="button"
              className="dp-nav"
              aria-label="Mes siguiente"
              disabled={sigOff}
              onClick={() => setMes(({ a, m }) => (m === 11 ? { a: a + 1, m: 0 } : { a, m: m + 1 }))}
            >
              ›
            </button>
          </div>
          <div className="dp-grid">
            {DIAS.map((d, i) => (
              <span key={i} className="dp-dow" aria-hidden="true">
                {d}
              </span>
            ))}
            {Array.from({ length: hueco }, (_, i) => (
              <span key={`h${i}`} />
            ))}
            {Array.from({ length: total }, (_, i) => {
              const iso = isoDe(mes.a, mes.m, i + 1);
              const ocupado = (dias[iso] ?? 0) > 0;
              return (
                <button
                  key={iso}
                  type="button"
                  data-dpd={iso}
                  className={`dp-d${iso === hoy ? " today" : ""}${iso === sel ? " sel" : ""}`}
                  disabled={fuera(iso)}
                  tabIndex={iso === foco ? 0 : -1}
                  aria-label={`${textoDia(iso)}${ocupado ? ", con visitas" : ""}`}
                  aria-pressed={iso === sel}
                  onClick={() => {
                    if (fuera(iso)) return;
                    setSel(iso);
                    irA(iso);
                  }}
                >
                  {i + 1}
                  {ocupado ? <i aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          <div className="dp-foot">
            <span className="dp-sel">{sel ? textoDia(sel) : "Sin fecha"}</span>
            <button type="button" className="link" onClick={() => setSel("")}>
              Limpiar
            </button>
            <button type="button" className="btn-pri sm" disabled={!sel} onClick={aplicar}>
              Aplicar
            </button>
          </div>
        </div>
        </CapaFlotante>
      ) : null}
    </>
  );
}
