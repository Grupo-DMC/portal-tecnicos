import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/visitas", () => ({ crearVisitaTecnicoAction: vi.fn() }));
vi.mock("@/app/actions/maestros", () => ({
  guardarClienteAction: vi.fn(),
  guardarMallAction: vi.fn(),
  guardarMarcaAction: vi.fn(),
  guardarSucursalAction: vi.fn(),
}));

import HojaAgregar from "@/components/tecnico/HojaAgregar";
import { guardarClienteAction } from "@/app/actions/maestros";
import { pintar } from "../helpers/componentes";

const REF = {
  permisos: ["visitas.ver"],
  clientes: [
    { id: 1, nombreFantasia: "Cliente Uno", activo: true },
    { id: 2, nombreFantasia: "Egaña Retail", activo: true },
    { id: 3, nombreFantasia: "Sin Sucursales", activo: true },
  ],
  sucursales: [
    { id: 10, clienteId: 1, nombre: "Tienda Centro", activo: true },
    { id: 11, clienteId: 1, nombre: "Tienda Mall", activo: true },
    { id: 20, clienteId: 2, nombre: "Egaña Retail Plaza", activo: true },
  ],
  motivos: [],
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  vi.mocked(guardarClienteAction).mockReset();
});

function abrir(permisos: string[] = ["visitas.ver"]) {
  const u = userEvent.setup();
  pintar(<HojaAgregar hoy="2026-10-26" onCerrar={() => undefined} />, { ...REF, permisos } as never);
  return u;
}

describe("«Agregar visita» del técnico: Cliente y Sucursal", () => {
  it("son selectores buscables con los mismos ids que usan las etiquetas", () => {
    abrir();
    expect(screen.getByRole("combobox", { name: "Cliente" })).toHaveAttribute("id", "taCli");
    expect(screen.getByRole("combobox", { name: "Sucursal" })).toHaveAttribute("id", "taSuc");
    // Solo los clientes con sucursales activas.
    expect(screen.getByRole("combobox", { name: "Cliente" })).toHaveAttribute("placeholder", "Elige el cliente");
  });

  it("Sucursal parte inhabilitada y el cliente se filtra escribiendo, sin importar tildes", async () => {
    const u = abrir();
    const suc = screen.getByRole("combobox", { name: "Sucursal" });
    expect(suc).toBeDisabled();
    expect(suc).toHaveAttribute("placeholder", "Primero elige el cliente");
    await u.type(screen.getByRole("combobox", { name: "Cliente" }), "egana");
    const opciones = screen.getAllByRole("option");
    expect(opciones).toHaveLength(1);
    expect(opciones[0]).toHaveTextContent("Egaña Retail");
  });

  it("un cliente con una sola sucursal la deja elegida; con varias, hay que elegir (y se filtra)", async () => {
    const u = abrir();
    const cli = screen.getByRole("combobox", { name: "Cliente" });
    await u.click(cli);
    expect(screen.queryByRole("option", { name: "Sin Sucursales" })).toBeNull();
    await u.click(screen.getByRole("option", { name: "Egaña Retail" }));
    expect(screen.getByRole("combobox", { name: "Sucursal" })).toHaveValue("Egaña Retail Plaza");

    await u.click(cli);
    await u.click(screen.getByRole("option", { name: "Cliente Uno" }));
    const suc = screen.getByRole("combobox", { name: "Sucursal" });
    expect(suc).toBeEnabled();
    expect(suc).toHaveValue("");
    await u.type(suc, "mall");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await u.click(screen.getByRole("option", { name: "Tienda Mall" }));
    expect(suc).toHaveValue("Tienda Mall");
  });

  it("sin permiso de crear no ofrece agregar cliente ni sucursal", async () => {
    const u = abrir();
    await u.click(screen.getByRole("combobox", { name: "Cliente" }));
    expect(screen.queryByText(/Agregar cliente nuevo/)).toBeNull();
    await u.click(screen.getByRole("option", { name: "Cliente Uno" }));
    await u.click(screen.getByRole("combobox", { name: "Sucursal" }));
    expect(screen.queryByText(/Agregar sucursal nueva/)).toBeNull();
  });

  it("con permiso, «Agregar cliente nuevo» abre el alta sobre la hoja y deja el cliente elegido", async () => {
    vi.mocked(guardarClienteAction).mockResolvedValue({ ok: true, id: 99 } as never);
    const u = abrir(["visitas.ver", "clientes.crear", "sucursales.crear"]);
    await u.click(screen.getByRole("combobox", { name: "Cliente" }));
    await u.type(screen.getByRole("combobox", { name: "Cliente" }), "Tienda Nueva");
    await u.click(screen.getByRole("option", { name: /Agregar cliente nuevo/ }));
    const alta = await screen.findByRole("dialog", { name: "Nuevo cliente" });
    // La hoja del técnico sigue abierta debajo.
    expect(screen.getByRole("dialog", { name: "Agregar visita" })).toBeInTheDocument();
    await u.type(within(alta).getByLabelText("Razón social"), "Tienda Nueva SpA");
    await u.type(within(alta).getByLabelText("RUT"), "76.123.456-0");
    await u.click(within(alta).getByRole("button", { name: "Crear cliente" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nuevo cliente" })).toBeNull());
    expect(screen.getByRole("combobox", { name: "Cliente" })).toHaveValue("Tienda Nueva");
    // Un cliente nuevo no tiene sucursales: el campo sigue activo para agregarle la primera.
    const suc = screen.getByRole("combobox", { name: "Sucursal" });
    expect(suc).toBeEnabled();
    await u.click(suc);
    expect(screen.getByRole("option", { name: "Agregar sucursal nueva" })).toBeInTheDocument();
  });
});
