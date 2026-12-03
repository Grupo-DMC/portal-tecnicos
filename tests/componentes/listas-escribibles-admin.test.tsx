import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Desplegable from "@/components/ui/Desplegable";
import SelectBuscable from "@/components/ui/SelectBuscable";
import CambiarProblema from "@/components/admin/problemas/CambiarProblema";
import { pintar } from "../helpers/componentes";

vi.mock("@/app/actions/admin", () => ({ actualizarProblemaAction: vi.fn() }));

const ESTADOS = [
  { id: 1, codigo: "ABIERTO", nombre: "Abierto", orden: 1, activo: true },
  { id: 2, codigo: "EN_GESTION", nombre: "En gestión", orden: 2, activo: true },
  { id: 3, codigo: "RESUELTO", nombre: "Resuelto", orden: 3, activo: true },
  { id: 4, codigo: "DESCARTADO", nombre: "Descartado", orden: 4, activo: true },
];
const TIPOS = ["Antena", "Pórtico", "Sensor", "Etiqueta", "Cable"].map((nombre, i) => ({
  id: i + 1,
  codigo: nombre.toUpperCase(),
  nombre,
  grupoLabel: null,
  singular: null,
  ayuda: null,
  orden: i,
  activo: true,
}));

describe("listas escribibles del panel (frente C2)", () => {
  it("«Estado o tipo» de un problema: el estado y el tipo se filtran escribiendo", async () => {
    const u = userEvent.setup();
    pintar(
      <CambiarProblema
        problema={{ id: 7, estado: "ABIERTO", tipoCodigo: "ANTENA", agenda: null }}
        visitas={[]}
        estados={ESTADOS as never}
        onAviso={() => undefined}
        onHecho={() => undefined}
      />,
      { problemas: TIPOS as never, estadosProblema: ESTADOS as never }
    );
    const tipo = screen.getByRole("combobox", { name: "Tipo de falla" });
    expect(tipo).toHaveAttribute("id", "ct-7");
    await u.click(tipo);
    await u.type(tipo, "porti");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option")).toHaveTextContent("Pórtico");
    await u.click(screen.getByRole("option"));
    expect(tipo).toHaveValue("Pórtico");

    const estado = screen.getByRole("combobox", { name: "Estado" });
    await u.click(estado);
    await u.type(estado, "gesti");
    expect(screen.getByRole("option")).toHaveTextContent("En gestión");
  });

  it("una lista abierta dentro de un menú (Desplegable) no lo cierra al elegir una opción", async () => {
    const u = userEvent.setup();
    function Menu() {
      return (
        <Desplegable claseBoton="btn" boton="Abrir">
          {() => <SelectBuscable ariaLabel="Tipo" valor="" opciones={[{ v: "1", t: "Uno" }, { v: "2", t: "Dos" }]} onChange={() => undefined} />}
        </Desplegable>
      );
    }
    pintar(<Menu />);
    await u.click(screen.getByRole("button", { name: "Abrir" }));
    await u.click(screen.getByRole("combobox", { name: "Tipo" }));
    await u.click(screen.getByRole("option", { name: /Dos/ }));
    expect(screen.getByRole("combobox", { name: "Tipo" })).toBeInTheDocument();
  });
});
