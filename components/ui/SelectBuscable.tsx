"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { normalizar } from "@/lib/ui/normalizar";
import { CapaFlotante, useCerrarFlotante, useFlotante } from "@/components/ui/Flotante";

export interface OpcionSelect {
  v: string;
  t: string;
  /** Deshabilitada: se ve atenuada, no se puede elegir y las flechas la saltan (como un `<option disabled>`). */
  d?: boolean;
}

/** Desde cuántas opciones conviene dejar de mostrar «Selecciona…» y pedir que se escriba. */
const LISTA_LARGA = 7;

/**
 * Selector con lista desplegable. Reemplazo directo de `<select className="input">`:
 *
 * - Al enfocar o tocar muestra TODAS las opciones; solo filtra cuando se escribe
 *   (sin importar tildes ni mayúsculas).
 * - Con `buscar={false}` es un desplegable puro (no se escribe, no sale el
 *   teclado del celular): para listas cortas como estado, plan o región.
 * - `onAgregar` cierra la lista con la opción «Agregar nuevo» (ver SelectConAlta).
 *
 * El valor es el mismo string que usaba el `<select>`, así que los formularios
 * no cambian. Si `valor` no calza con ninguna opción (por ejemplo `""` sin una
 * opción vacía) se muestra `placeholder`, como la opción «Selecciona…» de un select.
 *
 * Teclado: ↑ ↓ mueven (saltan las deshabilitadas), Enter elige, Esc cierra solo
 * la lista (sin cerrar la hoja o el diálogo de abajo) y Tab/clic afuera la cierran.
 */
export default function SelectBuscable({
  id,
  valor,
  opciones,
  onChange,
  placeholder,
  ariaLabel,
  ariaDescribedby,
  invalido = false,
  requerido = false,
  disabled = false,
  name,
  title,
  buscar = true,
  className = "",
  claseCampo = "input",
  onAgregar,
  textoAgregar = "Agregar nuevo",
  agregarInhabilitado,
}: {
  /** Llega al `<input>`: así `<label htmlFor={id}>` enfoca el campo. */
  id?: string;
  valor: string;
  opciones: OpcionSelect[];
  onChange: (v: string) => void;
  /**
   * Lo que se ve cuando no hay nada elegido. Por defecto «Selecciona…», o
   * «Escribe para buscar…» si la lista es larga.
   */
  placeholder?: string;
  ariaLabel?: string;
  /** Id del texto que explica o corrige el campo (el `aria-describedby` del select). */
  ariaDescribedby?: string;
  /** El campo tiene un error: pinta el borde rojo (`aria-invalid`). */
  invalido?: boolean;
  /** Marca el campo como obligatorio para lectores de pantalla (`aria-required`). */
  requerido?: boolean;
  disabled?: boolean;
  /** Si viene, se envía el valor elegido en un `<input type="hidden">` dentro de un `<form>`. */
  name?: string;
  /** Tooltip del campo cerrado; por defecto, el texto elegido (útil cuando se trunca). */
  title?: string;
  /** `false`: no se puede escribir, solo elegir. Por defecto se escribe para filtrar. */
  buscar?: boolean;
  className?: string;
  /**
   * La clase base del campo. Por defecto la del panel (`.input`); el celular
   * pasa la suya, que es más alta y con el fondo de las hojas del móvil.
   */
  claseCampo?: string;
  /**
   * Si viene, la lista cierra con la opción «Agregar nuevo»: sirve para crear
   * lo que todavía no existe sin salir del formulario. Lo que se haya escrito
   * en el campo se entrega como sugerencia para el nombre.
   */
  onAgregar?: (escrito: string) => void;
  textoAgregar?: string;
  /** Deja la opción «Agregar nuevo» visible pero sin poder usarse, con esta explicación breve debajo. */
  agregarInhabilitado?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [resaltado, setResaltado] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  /** El resaltado cambió con el teclado: solo entonces hay que desplazar la lista. */
  const porTeclado = useRef(false);
  const estilo = useFlotante(abierto, campo, lista, { altoMaximo: 260 });
  const uid = useId();
  const base = id ?? uid;

  const elegida = opciones.find((o) => o.v === valor) ?? null;

  const filtrar = (escrito: string) => {
    const q = normalizar(escrito);
    return q ? opciones.filter((o) => normalizar(o.t).includes(q)) : opciones;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `filtrar` solo depende de `opciones`
  const filtradas = useMemo(() => filtrar(texto), [opciones, texto]);

  // La opción «Agregar nuevo» es un elemento más al final: se alcanza con las flechas.
  const hayAgregar = Boolean(onAgregar);
  const total = filtradas.length + (hayAgregar ? 1 : 0);
  const sinUso = (i: number) => (i < filtradas.length ? Boolean(filtradas[i].d) : Boolean(agregarInhabilitado));

  // Esc o un clic fuera cierran la lista y descartan lo tecleado sin elegir.
  useCerrarFlotante(abierto, () => cerrar(), [caja, lista]);

  useEffect(() => {
    if (!abierto || !porTeclado.current) return;
    porTeclado.current = false;
    lista.current?.querySelector(`[data-i="${resaltado}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [abierto, resaltado]);

  function abrir() {
    if (disabled || abierto) return;
    // Se abre sobre lo que ya estaba elegido, para que se vea dónde está.
    const i = opciones.findIndex((o) => o.v === valor && !o.d);
    setResaltado(i >= 0 ? i : Math.max(0, opciones.findIndex((o) => !o.d)));
    porTeclado.current = i > 0;
    setAbierto(true);
  }

  function cerrar() {
    setAbierto(false);
    setTexto("");
    setResaltado(0);
  }

  function elegir(o: OpcionSelect) {
    if (o.d) return;
    onChange(o.v);
    cerrar();
  }

  function agregar() {
    if (agregarInhabilitado || !onAgregar) return;
    const escrito = texto.trim();
    cerrar();
    onAgregar(escrito);
  }

  /** Mueve el resaltado saltando lo deshabilitado; en los extremos se queda. */
  function mover(paso: 1 | -1) {
    porTeclado.current = true;
    setResaltado((actual) => {
      for (let i = actual + paso; i >= 0 && i < total; i += paso) {
        if (!sinUso(i)) return i;
      }
      return actual;
    });
  }

  function onTeclas(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!abierto) return abrir();
      mover(1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!abierto) return abrir();
      mover(-1);
      return;
    }
    // En una lista de solo lectura no hay texto que escribir: Espacio la abre, como un `<select>`.
    if (e.key === " " && !buscar && !abierto) {
      e.preventDefault();
      return abrir();
    }
    if (e.key === "Enter" && abierto) {
      e.preventDefault();
      if (resaltado < filtradas.length) elegir(filtradas[resaltado]);
      else if (hayAgregar && resaltado === filtradas.length) agregar();
    }
  }

  const textoCampo = abierto && buscar ? texto : (elegida?.t ?? "");
  const vacio = placeholder ?? (buscar && opciones.length >= LISTA_LARGA ? "Escribe para buscar…" : "Selecciona…");

  return (
    <div ref={caja} className="relative">
      <input
        ref={campo}
        id={id}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={abierto ? `${base}-lista` : undefined}
        aria-activedescendant={abierto && total ? `${base}-op-${resaltado}` : undefined}
        aria-autocomplete={buscar ? "list" : "none"}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedby}
        aria-invalid={invalido ? true : undefined}
        aria-required={requerido ? true : undefined}
        disabled={disabled}
        readOnly={!buscar}
        // Nada se autocompleta: el navegador ofrecía valores de otros formularios.
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={textoCampo}
        placeholder={elegida ? elegida.t : vacio}
        // Se abre con clic, al escribir o con ↓/↑, nunca solo por recibir el foco: las
        // hojas enfocan su primer campo al abrirse y la lista se desplegaba sola.
        onClick={abrir}
        // Tab o cualquier salida del foco cierra la lista; clicar dentro de ella no
        // le quita el foco al campo (ver `onMouseDown` de la lista).
        onBlur={(e) => {
          if (!lista.current?.contains(e.relatedTarget as Node | null)) cerrar();
        }}
        onChange={(e) => {
          setTexto(e.target.value);
          setAbierto(true);
          // Sobre la primera opción que se pueda elegir, para que Enter la tome.
          setResaltado(Math.max(0, filtrar(e.target.value).findIndex((o) => !o.d)));
        }}
        onKeyDown={onTeclas}
        // El relleno derecho va en línea: reglas de pantalla sin capa (`.tp-sheet .input`,
        // `.tf .input`) ponen su propio `padding` y dejarían el texto bajo la flecha.
        style={{ paddingRight: "2.375rem", ...(!buscar && !disabled ? { cursor: "pointer", caretColor: "transparent" } : null) }}
        className={`${claseCampo} pr-9.5 truncate ${className}`}
        title={title ?? (!abierto && elegida ? elegida.t : undefined)}
      />
      {name ? <input type="hidden" name={name} value={valor} readOnly /> : null}
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--color-text)"
        strokeWidth="2.2"
        className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
        style={{ transform: `rotate(${abierto ? 180 : 0}deg)`, opacity: disabled ? 0.4 : undefined }}
      >
        <path d="M6 9l6 6 6-6" />
      </svg>

      {abierto ? (
        <CapaFlotante>
          <div
            ref={lista}
            id={`${base}-lista`}
            role="listbox"
            style={estilo}
            // Que el clic en una opción no le quite el foco al campo: sin esto el
            // `onBlur` cerraría la lista antes de que el clic llegue a la opción.
            onMouseDown={(e) => e.preventDefault()}
            className="overflow-y-auto bg-[var(--color-bg)] border border-[var(--color-line)] rounded-[14px] shadow-[0_6px_18px_rgba(0,0,0,.18)]"
          >
            {filtradas.map((o, i) => {
              const activo = o.v === valor;
              return (
                <button
                  key={o.v || `vacio-${i}`}
                  id={`${base}-op-${i}`}
                  data-i={i}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={activo}
                  aria-disabled={o.d ? true : undefined}
                  onMouseEnter={() => !o.d && setResaltado(i)}
                  onClick={() => elegir(o)}
                  className="w-full flex items-center gap-2 min-h-10 px-3 text-left text-ui leading-[1.25] border-0"
                  style={{
                    background: i === resaltado ? "var(--color-surface)" : "transparent",
                    color: "var(--color-text)",
                    fontWeight: activo ? 800 : 400,
                    opacity: o.d ? 0.45 : undefined,
                    cursor: o.d ? "not-allowed" : "pointer",
                  }}
                >
                  {activo ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <path d="M4 12l5 5L20 6" />
                    </svg>
                  ) : (
                    <span className="w-3.5" />
                  )}
                  <span className="flex-1 min-w-0 truncate" title={o.t}>
                    {o.t}
                  </span>
                </button>
              );
            })}
            {filtradas.length === 0 ? (
              <div className="px-3 py-3 text-meta opacity-66">
                {texto.trim() ? `Nada coincide con «${texto}».` : "No hay opciones."}
              </div>
            ) : null}
            {onAgregar ? (
              <button
                id={`${base}-op-${filtradas.length}`}
                data-i={filtradas.length}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={false}
                aria-disabled={agregarInhabilitado ? true : undefined}
                onMouseEnter={() => !agregarInhabilitado && setResaltado(filtradas.length)}
                onClick={agregar}
                className="sticky bottom-0 w-full flex items-center gap-2 min-h-11 px-3 text-left text-ui font-semibold border-0 border-t border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-accent-800)] hover:brightness-95"
                style={{
                  cursor: agregarInhabilitado ? "not-allowed" : "pointer",
                  opacity: agregarInhabilitado ? 0.7 : undefined,
                  outline: resaltado === filtradas.length && !agregarInhabilitado ? "2px solid var(--color-accent-800)" : undefined,
                  outlineOffset: -2,
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                <span className="flex-1 min-w-0">
                  {textoAgregar}
                  {texto.trim() && !agregarInhabilitado ? ` «${texto.trim()}»` : ""}
                  {agregarInhabilitado ? (
                    <span className="block text-cap font-normal opacity-80">{agregarInhabilitado}</span>
                  ) : null}
                </span>
              </button>
            ) : null}
          </div>
        </CapaFlotante>
      ) : null}
    </div>
  );
}
