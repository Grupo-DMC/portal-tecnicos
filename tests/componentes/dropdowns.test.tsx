import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import SelectBuscable from "@/components/ui/SelectBuscable";
import SelectMultiple from "@/components/ui/SelectMultiple";
import SelectConAlta from "@/components/ui/SelectConAlta";
import PanelLateral from "@/components/ui/PanelLateral";
import { guardarMarcaAction } from "@/app/actions/maestros";
import { pintar, router } from "../helpers/componentes";

vi.mock("@/app/actions/maestros", () => ({
  guardarClienteAction: vi.fn(),
  guardarMallAction: vi.fn(),
  guardarMarcaAction: vi.fn(),
  guardarSucursalAction: vi.fn(),
}));

const OPCIONES = [
  { v: "", t: "Todas" },
  { v: "1", t: "Egaña Centro" },
  { v: "2", t: "Plaza Norte" },
  { v: "3", t: "Mall del Sur" },
];

function Buscable({ inicial, onChange, ...resto }: Partial<React.ComponentProps<typeof SelectBuscable>> & { inicial?: string }) {
  const [v, setV] = useState(inicial ?? "");
  return (
    <SelectBuscable
      ariaLabel="Sucursal"
      opciones={OPCIONES}
      {...resto}
      valor={v}
      onChange={(x) => {
        setV(x);
        onChange?.(x);
      }}
    />
  );
}

describe("SelectBuscable", () => {
  it("muestra la opción elegida; el foco solo no abre la lista, el clic sí", async () => {
    const u = userEvent.setup();
    render(<Buscable inicial="2" />);
    const campo = screen.getByRole("combobox", { name: "Sucursal" });
    expect(campo).toHaveAttribute("placeholder", "Plaza Norte");
    expect(screen.queryByRole("listbox")).toBeNull();
    // Una hoja que enfoca su primer campo al abrirse no debe desplegarle la lista.
    act(() => campo.focus());
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(campo).toHaveValue("Plaza Norte");
    await u.click(campo);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(4);
    expect(screen.getByRole("option", { name: /Plaza Norte/ })).toHaveAttribute("aria-selected", "true");
  });

  it("filtra al escribir, sin importar tildes ni mayúsculas", async () => {
    const u = userEvent.setup();
    render(<Buscable />);
    await u.type(screen.getByRole("combobox"), "EGANA");
    const opciones = screen.getAllByRole("option");
    expect(opciones).toHaveLength(1);
    expect(opciones[0]).toHaveTextContent("Egaña Centro");
  });

  it("si nada coincide lo dice con lo escrito", async () => {
    const u = userEvent.setup();
    render(<Buscable />);
    await u.type(screen.getByRole("combobox"), "zzz");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("Nada coincide con «zzz».")).toBeInTheDocument();
  });

  it("al hacer clic en una opción la elige y cierra la lista", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Buscable onChange={onChange} />);
    await u.click(screen.getByRole("combobox"));
    await u.click(screen.getByRole("option", { name: /Mall del Sur/ }));
    expect(onChange).toHaveBeenCalledWith("3");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("combobox")).toHaveValue("Mall del Sur");
  });

  it("se maneja con el teclado: flechas, Enter y Escape", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Buscable onChange={onChange} />);
    const campo = screen.getByRole("combobox");
    await u.click(campo);
    await u.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("2");

    await u.click(campo);
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("un clic fuera cierra la lista y descarta lo tecleado sin elegir", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(
      <div>
        <Buscable onChange={onChange} inicial="1" />
        <button>afuera</button>
      </div>
    );
    await u.click(screen.getByRole("combobox"));
    await u.type(screen.getByRole("combobox"), "plaza");
    await u.click(screen.getByRole("button", { name: "afuera" }));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toHaveValue("Egaña Centro");
  });

  it("«Agregar nuevo» solo aparece si el padre lo pide, y entrega lo escrito", async () => {
    const u = userEvent.setup();
    const { unmount } = render(<Buscable />);
    await u.click(screen.getByRole("combobox"));
    expect(screen.queryByText(/Agregar nuevo/)).toBeNull();
    unmount();

    const onAgregar = vi.fn();
    render(<Buscable onAgregar={onAgregar} />);
    await u.click(screen.getByRole("combobox"));
    await u.type(screen.getByRole("combobox"), "Tienda Sur");
    await u.click(screen.getByText(/Agregar nuevo «Tienda Sur»/));
    expect(onAgregar).toHaveBeenCalledWith("Tienda Sur");
  });

  it("disabled: no abre la lista ni deja elegir", async () => {
    const u = userEvent.setup();
    render(<Buscable inicial="2" disabled />);
    const campo = screen.getByRole("combobox");
    expect(campo).toBeDisabled();
    await u.click(campo);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(campo).toHaveValue("Plaza Norte");
  });

  it("invalido pinta aria-invalid; sin error no lo pone; describedby y required llegan al campo", () => {
    const { rerender } = render(<SelectBuscable ariaLabel="Cliente" valor="" opciones={OPCIONES} onChange={() => undefined} invalido ariaDescribedby="msg" requerido />);
    const campo = screen.getByRole("combobox");
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo).toHaveAttribute("aria-describedby", "msg");
    expect(campo).toHaveAttribute("aria-required", "true");
    rerender(<SelectBuscable ariaLabel="Cliente" valor="" opciones={OPCIONES} onChange={() => undefined} />);
    expect(screen.getByRole("combobox")).not.toHaveAttribute("aria-invalid");
  });

  it("el id llega al input: el <label htmlFor> lo enfoca y lo nombra", async () => {
    const u = userEvent.setup();
    render(
      <div>
        <label htmlFor="cli">Cliente</label>
        <SelectBuscable id="cli" valor="" opciones={OPCIONES} onChange={() => undefined} />
      </div>
    );
    expect(screen.getByRole("combobox", { name: "Cliente" })).toHaveAttribute("id", "cli");
    await u.click(screen.getByText("Cliente"));
    expect(screen.getByRole("combobox")).toHaveFocus();
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("sin nada elegido muestra el placeholder (o «Selecciona…» por defecto)", () => {
    const { unmount } = render(<SelectBuscable ariaLabel="Plan" valor="x" opciones={OPCIONES} onChange={() => undefined} />);
    expect(screen.getByRole("combobox")).toHaveAttribute("placeholder", "Selecciona…");
    unmount();
    render(<SelectBuscable ariaLabel="Plan" valor="" opciones={[]} placeholder="Elige el cliente" onChange={() => undefined} />);
    expect(screen.getByRole("combobox")).toHaveAttribute("placeholder", "Elige el cliente");
  });

  it("lista corta con buscar={false}: muestra todo, no se escribe y se elige como un select", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    const corta = [
      { v: "A", t: "Activo" },
      { v: "B", t: "Pausado" },
      { v: "C", t: "Cerrado" },
    ];
    render(<Buscable opciones={corta} buscar={false} onChange={onChange} inicial="B" />);
    const campo = screen.getByRole("combobox");
    expect(campo).toHaveAttribute("readonly");
    await u.click(campo);
    await u.keyboard("zzz");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(campo).toHaveValue("Pausado");
    await u.click(screen.getByRole("option", { name: /Cerrado/ }));
    expect(onChange).toHaveBeenCalledWith("C");
    // Con el foco ya puesto, un nuevo clic vuelve a abrir.
    await u.click(campo);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("al abrir resalta lo elegido, y las flechas saltan las opciones deshabilitadas", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    const conD = [
      { v: "1", t: "Uno" },
      { v: "2", t: "Dos", d: true },
      { v: "3", t: "Tres" },
    ];
    render(<Buscable opciones={conD} onChange={onChange} inicial="1" />);
    await u.click(screen.getByRole("combobox"));
    expect(screen.getByRole("option", { name: /Dos/ })).toHaveAttribute("aria-disabled", "true");
    await u.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("3");
    await u.click(screen.getByRole("combobox"));
    await u.click(screen.getByRole("option", { name: /Dos/ }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("Tab cierra la lista sin elegir", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(
      <div>
        <Buscable onChange={onChange} />
        <button>siguiente</button>
      </div>
    );
    await u.click(screen.getByRole("combobox"));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await u.tab();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: "siguiente" })).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("«Agregar nuevo» se alcanza con el teclado y puede quedar inhabilitado con su explicación", async () => {
    const u = userEvent.setup();
    const onAgregar = vi.fn();
    const { unmount } = render(<Buscable onAgregar={onAgregar} />);
    await u.type(screen.getByRole("combobox"), "zzz");
    await u.keyboard("{Enter}");
    expect(onAgregar).toHaveBeenCalledWith("zzz");
    unmount();

    const otro = vi.fn();
    render(<Buscable onAgregar={otro} agregarInhabilitado="Elige primero el cliente" />);
    await u.click(screen.getByRole("combobox"));
    expect(screen.getByText("Elige primero el cliente")).toBeInTheDocument();
    await u.click(screen.getByRole("option", { name: /Agregar nuevo/ }));
    expect(otro).not.toHaveBeenCalled();
  });

  it("Esc cierra solo la lista: la hoja de abajo sigue abierta hasta el segundo Esc", async () => {
    const u = userEvent.setup();
    const onCerrar = vi.fn();
    render(
      <PanelLateral titulo="Hoja" onCerrar={onCerrar}>
        <Buscable />
      </PanelLateral>
    );
    await u.click(screen.getByRole("combobox"));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onCerrar).not.toHaveBeenCalled();
    await u.keyboard("{Escape}");
    expect(onCerrar).toHaveBeenCalledTimes(1);
  });

  it("con name envía el valor en un campo oculto", () => {
    const { container } = render(<Buscable inicial="2" name="sucursal" />);
    expect(container.querySelector('input[type="hidden"][name="sucursal"]')).toHaveValue("2");
  });
});

describe("SelectMultiple", () => {
  function Multiple({ onChange = vi.fn(), inicial = [] as string[] }) {
    const [v, setV] = useState<string[]>(inicial);
    return (
      <div>
        <SelectMultiple
          ariaLabel="Estado"
          valores={v}
          opciones={[
            { v: "A", t: "Programada" },
            { v: "B", t: "Completada" },
            { v: "C", t: "Cancelada" },
          ]}
          textoVacio="Todos los estados"
          onChange={(x) => {
            setV(x);
            onChange(x);
          }}
        />
        <button>afuera</button>
      </div>
    );
  }

  it("con nada marcado dice «Todos…»; con 1-2 lista los nombres y con más cuenta", async () => {
    const u = userEvent.setup();
    render(<Multiple />);
    const boton = screen.getByRole("combobox", { name: "Estado" });
    expect(boton).toHaveTextContent("Todos los estados");
    await u.click(boton);
    await u.click(screen.getByRole("option", { name: /Programada/ }));
    await u.click(screen.getByRole("option", { name: /Completada/ }));
    expect(boton).toHaveTextContent("Programada, Completada");
    await u.click(screen.getByRole("option", { name: /Cancelada/ }));
    expect(boton).toHaveTextContent("3 seleccionados");
  });

  it("entrega lo marcado UNA sola vez, al cerrar (cada cambio de filtro navega)", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Multiple onChange={onChange} />);
    await u.click(screen.getByRole("combobox", { name: "Estado" }));
    await u.click(screen.getByText("Programada"));
    await u.click(screen.getByText("Cancelada"));
    expect(onChange).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "afuera" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["A", "C"]);
  });

  it("si no cambió nada al cerrar, no dispara el cambio", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Multiple onChange={onChange} inicial={["B"]} />);
    await u.click(screen.getByRole("combobox", { name: "Estado" }));
    await u.click(screen.getByRole("button", { name: "afuera" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("«Quitar selección» vacía lo marcado y «Aplicar» lo entrega", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(<Multiple onChange={onChange} inicial={["A", "B"]} />);
    await u.click(screen.getByRole("combobox", { name: "Estado" }));
    await u.click(screen.getByRole("button", { name: "Quitar selección" }));
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("la búsqueda aparece siempre, también con pocas opciones, y filtra sin importar tildes", async () => {
    const u = userEvent.setup();
    const opciones = Array.from({ length: 8 }, (_, i) => ({ v: String(i), t: i === 3 ? "Región de Ñuble" : `Región ${i}` }));
    const { unmount } = render(
      <SelectMultiple ariaLabel="Zona" valores={[]} opciones={opciones.slice(0, 3)} textoVacio="Todas" onChange={() => undefined} />
    );
    await u.click(screen.getByRole("combobox", { name: "Zona" }));
    await u.type(screen.getByPlaceholderText("Escribe para filtrar..."), "2");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    unmount();

    render(<SelectMultiple ariaLabel="Zona" valores={[]} opciones={opciones} textoVacio="Todas" onChange={() => undefined} />);
    await u.click(screen.getByRole("combobox", { name: "Zona" }));
    await u.type(screen.getByPlaceholderText("Escribe para filtrar..."), "nuble");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option")).toHaveTextContent("Región de Ñuble");
  });
});

describe("SelectConAlta (alta rápida desde el dropdown)", () => {
  const props = { ariaLabel: "Cliente", valor: "", opciones: OPCIONES, onChange: vi.fn() };

  it("sin el permiso de crear no ofrece «Agregar … nuevo»", async () => {
    const u = userEvent.setup();
    pintar(<SelectConAlta {...props} alta="cliente" />, { permisos: ["clientes.ver"] });
    await u.click(screen.getByRole("combobox"));
    expect(screen.queryByText(/Agregar cliente nuevo/)).toBeNull();
  });

  it("con el permiso lo ofrece, y abre el diálogo de alta con lo escrito como sugerencia", async () => {
    const u = userEvent.setup();
    pintar(<SelectConAlta {...props} alta="cliente" />, { permisos: ["clientes.ver", "clientes.crear"] });
    await u.click(screen.getByRole("combobox"));
    await u.type(screen.getByRole("combobox"), "Nueva Empresa");
    await u.click(screen.getByText(/Agregar cliente nuevo «Nueva Empresa»/));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByDisplayValue("Nueva Empresa")).toBeInTheDocument();
  });

  it("el permiso es del tipo de alta: crear mall no habilita agregar sucursales", async () => {
    const u = userEvent.setup();
    pintar(<SelectConAlta {...props} alta="sucursal" />, { permisos: ["malls.crear"] });
    await u.click(screen.getByRole("combobox"));
    expect(screen.queryByText(/Agregar sucursal nueva/)).toBeNull();
  });

  it.each([
    ["cliente", "Agregar cliente nuevo", "clientes.crear"],
    ["marca", "Agregar marca nueva", "marcas.crear"],
    ["mall", "Agregar mall nuevo", "malls.crear"],
    ["sucursal", "Agregar sucursal nueva", "sucursales.crear"],
  ] as const)("el texto de %s concuerda en género: «%s»", async (alta, texto, permiso) => {
    const u = userEvent.setup();
    pintar(<SelectConAlta {...props} alta={alta} clienteId="1" />, { permisos: [permiso] });
    await u.click(screen.getByRole("combobox"));
    expect(screen.getByRole("option", { name: texto })).toBeInTheDocument();
  });

  it("una marca o sucursal sin cliente elegido: la opción se ve inhabilitada con su explicación", async () => {
    const u = userEvent.setup();
    pintar(<SelectConAlta {...props} alta="marca" clienteId="" />, { permisos: ["marcas.crear"] });
    await u.click(screen.getByRole("combobox"));
    const opcion = screen.getByRole("option", { name: /Agregar marca nueva/ });
    expect(opcion).toHaveAttribute("aria-disabled", "true");
    expect(within(opcion).getByText("Elige primero el cliente")).toBeInTheDocument();
    await u.click(opcion);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("disabled, invalido y el resto de props llegan al campo", () => {
    pintar(<SelectConAlta {...props} alta="cliente" disabled invalido ariaDescribedby="m" />, { permisos: ["clientes.crear"] });
    const campo = screen.getByRole("combobox");
    expect(campo).toBeDisabled();
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo).toHaveAttribute("aria-describedby", "m");
  });

  it("al crear: elige el nuevo valor, refresca, y lo muestra aunque las opciones aún no lo traigan", async () => {
    vi.mocked(guardarMarcaAction).mockResolvedValue({ ok: true, id: 77 } as never);
    router.refresh.mockClear();
    const u = userEvent.setup();
    const onChange = vi.fn();
    function Form() {
      const [v, setV] = useState("");
      return (
        <SelectConAlta
          ariaLabel="Marca"
          valor={v}
          opciones={[{ v: "5", t: "Marca existente" }]}
          onChange={(x) => {
            setV(x);
            onChange(x);
          }}
          alta="marca"
          clienteId="1"
        />
      );
    }
    pintar(<Form />, { permisos: ["marcas.crear"] });
    await u.click(screen.getByRole("combobox"));
    await u.type(screen.getByRole("combobox"), "Marca Nueva");
    await u.click(screen.getByRole("option", { name: /Agregar marca nueva «Marca Nueva»/ }));
    const dialogo = await screen.findByRole("dialog", { name: "Nueva marca" });
    // El cliente va fijo y el nombre viene sugerido.
    expect(within(dialogo).getByDisplayValue("Marca Nueva")).toBeInTheDocument();
    await u.click(within(dialogo).getByRole("button", { name: "Crear marca" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("77"));
    expect(guardarMarcaAction).toHaveBeenCalledWith(null, expect.objectContaining({ clienteId: 1, nombre: "Marca Nueva" }));
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("combobox")).toHaveValue("Marca Nueva");
  });

  it("el diálogo de alta queda sobre la hoja y Esc o un clic dentro no cierran la hoja de abajo", async () => {
    const u = userEvent.setup();
    const onCerrar = vi.fn();
    pintar(
      <PanelLateral titulo="Nueva visita" onCerrar={onCerrar}>
        <SelectConAlta {...props} alta="mall" />
      </PanelLateral>,
      { permisos: ["malls.crear"] }
    );
    await u.click(screen.getByRole("combobox"));
    await u.click(screen.getByRole("option", { name: /Agregar mall nuevo/ }));
    const alta = await screen.findByRole("dialog", { name: "Nuevo mall" });
    // Va en un portal del body, no dentro de la hoja.
    expect(alta.closest('[aria-label="Nueva visita"]')).toBeNull();
    expect(alta.parentElement).toHaveClass("alta-rapida");
    await u.click(within(alta).getByLabelText("Dirección"));
    expect(onCerrar).not.toHaveBeenCalled();
    // Con algo escrito, el primer Esc pregunta antes de descartar; nunca llega a la hoja.
    await u.keyboard("{Escape}");
    expect(onCerrar).not.toHaveBeenCalled();
    await u.click(await screen.findByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nuevo mall" })).toBeNull());
    expect(onCerrar).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Nueva visita" })).toBeInTheDocument();
  });

  it("Esc en un alta recién abierta (sin tocar nada) la cierra y deja la hoja", async () => {
    const u = userEvent.setup();
    const onCerrar = vi.fn();
    pintar(
      <PanelLateral titulo="Nueva visita" onCerrar={onCerrar}>
        <SelectConAlta {...props} alta="cliente" />
      </PanelLateral>,
      { permisos: ["clientes.crear"] }
    );
    await u.click(screen.getByRole("combobox"));
    await u.click(screen.getByRole("option", { name: /Agregar cliente nuevo/ }));
    await screen.findByRole("dialog", { name: "Nuevo cliente" });
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Nuevo cliente" })).toBeNull();
    expect(onCerrar).not.toHaveBeenCalled();
  });

  it("sin `alta` se comporta como un SelectBuscable normal", async () => {
    const u = userEvent.setup();
    pintar(<SelectConAlta {...props} />, { permisos: ["clientes.crear"] });
    await u.click(screen.getByRole("combobox"));
    expect(screen.queryByText(/Agregar/)).toBeNull();
  });
});
