import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import FiltrosBar from "@/components/admin/FiltrosBar";

const REGIONES = [
  { v: "", t: "Todas" },
  { v: "RM", t: "Metropolitana" },
  { v: "V", t: "Valparaíso" },
  { v: "VIII", t: "Biobío" },
];
const SI_NO = [
  { v: "", t: "Todos" },
  { v: "si", t: "Sí" },
  { v: "no", t: "No" },
];

function Barra({ onRegion = vi.fn() }: { onRegion?: (v: string) => void }) {
  const [region, setRegion] = useState("");
  const [rem, setRem] = useState("");
  return (
    <FiltrosBar
      campos={[
        { id: "f-region", label: "Región", valor: region, opciones: REGIONES, onChange: (v) => (setRegion(v), onRegion(v)) },
        { id: "f-rem", label: "Remota", valor: rem, opciones: SI_NO, onChange: setRem },
      ]}
      chips={[]}
      onLimpiar={() => undefined}
      conteo="0 registros"
    />
  );
}

describe("FiltrosBar: toda lista se filtra escribiendo", () => {
  it("una lista corta (4 opciones) ya no es un select nativo: se escribe y filtra sin importar tildes", async () => {
    const u = userEvent.setup();
    const onRegion = vi.fn();
    render(<Barra onRegion={onRegion} />);
    await u.click(screen.getByRole("button", { name: /^Filtros/ }));
    const campo = screen.getByRole("combobox", { name: "Región" });
    expect(campo.tagName).toBe("INPUT");
    await u.type(campo, "valpara");
    const opciones = screen.getAllByRole("option");
    expect(opciones).toHaveLength(1);
    await u.click(opciones[0]);
    expect(onRegion).toHaveBeenCalledWith("V");
    expect(screen.getByRole("combobox", { name: "Región" })).toHaveValue("Valparaíso");
  });

  it("una lista fija de 3 opciones (Todos/Sí/No) es un desplegable puro", async () => {
    const u = userEvent.setup();
    render(<Barra />);
    await u.click(screen.getByRole("button", { name: /^Filtros/ }));
    expect(screen.getByRole("combobox", { name: "Remota" })).toHaveAttribute("readonly");
  });
});
