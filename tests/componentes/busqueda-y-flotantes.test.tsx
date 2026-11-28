import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBusquedaServidor } from "@/lib/ui/busqueda";
import SelectBuscable from "@/components/ui/SelectBuscable";
import SelectMultiple from "@/components/ui/SelectMultiple";
import MenuAcciones from "@/components/ui/MenuAcciones";

// B-01: el hook común de las listas que filtra el servidor.
function Lista({ pedir }: { pedir: (p: { q: string }, s: AbortSignal) => Promise<string[] | undefined> }) {
  const [q, setQ] = useState("");
  const { datos, cargando } = useBusquedaServidor({ params: { q }, inicial: ["inicial"], pedir });
  return (
    <div>
      <input aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul aria-busy={cargando}>
        {datos.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

describe("useBusquedaServidor", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("no vuelve a pedir lo inicial y espera 250 ms tras la última tecla", async () => {
    const pedir = vi.fn(async (p: { q: string }) => [`r:${p.q}`]);
    render(<Lista pedir={pedir} />);
    await act(async () => vi.advanceTimersByTime(1000));
    expect(pedir).not.toHaveBeenCalled();
    const caja = screen.getByLabelText("Buscar");
    for (const ch of ["m", "ma", "mai"]) fireEvent.change(caja, { target: { value: ch } });
    await act(async () => vi.advanceTimersByTime(249));
    expect(pedir).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(pedir.mock.calls[0][0]).toEqual({ q: "mai" });
    await act(async () => {});
    expect(screen.getByText("r:mai")).toBeTruthy();
  });

  it("una respuesta vieja no pisa a la nueva: el pedido anterior se aborta", async () => {
    const resolver: Record<string, (v: string[]) => void> = {};
    const senales: AbortSignal[] = [];
    const pedir = vi.fn(
      (p: { q: string }, s: AbortSignal) =>
        new Promise<string[]>((r) => {
          senales.push(s);
          resolver[p.q] = r;
        })
    );
    render(<Lista pedir={pedir} />);
    const caja = screen.getByLabelText("Buscar");
    fireEvent.change(caja, { target: { value: "a" } });
    await act(async () => vi.advanceTimersByTime(250));
    fireEvent.change(caja, { target: { value: "ab" } });
    await act(async () => vi.advanceTimersByTime(250));
    expect(senales[0].aborted).toBe(true);
    await act(async () => resolver.ab(["nueva"]));
    await act(async () => resolver.a(["vieja"]));
    expect(screen.queryByText("vieja")).toBeNull();
    expect(screen.getByText("nueva")).toBeTruthy();
  });
});

// B-02: los desplegables van en un portal (no los recorta un padre con overflow) y Esc cierra primero el desplegable.
describe("desplegables en capa flotante", () => {
  const OPC = [
    { v: "1", t: "Sucursal con un nombre larguísimo, Cliente Comercial de Prueba Limitada" },
    { v: "2", t: "Maipú" },
    { v: "3", t: "Ñuñoa" },
    { v: "4", t: "Uno" },
    { v: "5", t: "Dos" },
    { v: "6", t: "Tres" },
    { v: "7", t: "Cuatro" },
  ];

  it("SelectBuscable: la lista cuelga del body, filtra sin tildes, corta el texto largo y Esc no llega al panel", async () => {
    const user = userEvent.setup();
    const alPanel = vi.fn();
    document.addEventListener("keydown", (e) => e.key === "Escape" && alPanel());
    render(
      <div style={{ overflow: "hidden" }} data-testid="padre">
        <SelectBuscable ariaLabel="Sucursal" valor="" opciones={OPC} onChange={() => {}} />
      </div>
    );
    await user.click(screen.getByRole("combobox"));
    const lista = screen.getByRole("listbox");
    expect(screen.getByTestId("padre").contains(lista)).toBe(false);
    expect(lista.closest("[data-flotante]")).toBeTruthy();
    expect(screen.getByTitle(OPC[0].t).className).toContain("truncate");
    await user.type(screen.getByRole("combobox"), "maipu");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Maipú"]);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(alPanel).not.toHaveBeenCalled();
  });

  it("SelectMultiple: Esc cierra y devuelve el foco al disparador", async () => {
    const user = userEvent.setup();
    render(<SelectMultiple ariaLabel="Técnicos" textoVacio="Todos" valores={[]} opciones={OPC} onChange={() => {}} />);
    const boton = screen.getByRole("combobox", { name: "Técnicos" });
    await user.click(boton);
    expect(screen.getByRole("listbox").closest("[data-flotante]")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(boton);
  });

  it("MenuAcciones: el menú va en el portal, clic afuera cierra y Esc devuelve el foco", async () => {
    const user = userEvent.setup();
    render(
      <MenuAcciones
        texto="Descargar"
        acciones={[
          { clave: "a", texto: "PDF", onSelect: () => {} },
          { clave: "b", texto: "Fotos", onSelect: () => {} },
        ]}
      />
    );
    const boton = screen.getByRole("button", { name: /Descargar/ });
    await user.click(boton);
    expect(screen.getByRole("menu").closest("[data-flotante]")).toBeTruthy();
    await user.click(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(boton);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(boton);
  });
});
