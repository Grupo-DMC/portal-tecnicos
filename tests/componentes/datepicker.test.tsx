import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DatePicker, { olvidarActividad, textoPeriodo } from "@/components/ui/DatePicker";

// Hoy fijo: jueves 26 de noviembre de 2026, a mediodía en Chile.
beforeEach(() => {
  olvidarActividad();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-26T15:00:00Z"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({ ok: true, json: async () => ({ mes: url.slice(-7), dias: { "2026-11-12": 3 } }) }))
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Rango() {
  const [v, setV] = useState({ d: "", h: "" });
  return (
    <>
      <DatePicker modo="range" etiqueta="Período" desde={v.d} hasta={v.h} onChange={(d, h) => setV({ d, h })} />
      <output data-testid="valor">{`${v.d}|${v.h}`}</output>
    </>
  );
}
function Uno({ minimo }: { minimo?: string }) {
  const [v, setV] = useState("");
  return (
    <>
      <DatePicker modo="single" etiqueta="Fecha" valor={v} minimo={minimo} onChange={setV} />
      <output data-testid="valor">{v}</output>
    </>
  );
}
const valor = () => screen.getByTestId("valor").textContent;
const dia = (n: number, mes = "noviembre") => screen.getByRole("button", { name: new RegExp(`^${n} de ${mes} de 2026`) });

describe("DatePicker · modo range", () => {
  it("abre con atajos, calendario y pie; el atajo marca el rango y Aplicar devuelve dd-mm-aaaa", async () => {
    const u = userEvent.setup();
    render(<Rango />);
    await u.click(screen.getByRole("button", { name: "Período" }));
    const dlg = screen.getByRole("dialog", { name: "Período" });
    expect(within(dlg).getByText("Noviembre 2026")).toBeInTheDocument();
    expect(within(dlg).getAllByText(/^[LMJVSD]$/).map((n) => n.textContent).join("")).toBe("LMMJVSD");
    for (const a of ["Hoy", "Últimos 7 días", "Últimos 30 días", "Este mes", "Mes anterior", "Este año", "Año anterior"])
      expect(within(dlg).getByRole("button", { name: a })).toBeInTheDocument();
    await u.click(within(dlg).getByRole("button", { name: "Últimos 7 días" }));
    expect(within(dlg).getByRole("button", { name: "Últimos 7 días" })).toHaveAttribute("aria-pressed", "true");
    expect(within(dlg).getByText("20 nov – 26 nov 2026")).toBeInTheDocument();
    expect(dia(20)).toHaveClass("es-ini");
    expect(dia(23)).toHaveClass("es-dentro");
    expect(dia(26)).toHaveClass("es-fin");
    await u.click(within(dlg).getByRole("button", { name: "Aplicar" }));
    expect(valor()).toBe("20-11-2026|26-11-2026");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Período: 20 nov – 26 nov 2026" })).toBeInTheDocument();
  });

  it("los días futuros y el mes siguiente quedan desactivados; hoy lleva su marca", async () => {
    const u = userEvent.setup();
    render(<Rango />);
    await u.click(screen.getByRole("button", { name: "Período" }));
    expect(dia(27)).toBeDisabled();
    expect(dia(26)).toHaveAttribute("aria-current", "date");
    expect(screen.getByRole("button", { name: "Ver mes siguiente" })).toBeDisabled();
    await u.click(screen.getByRole("button", { name: "Ver mes anterior" }));
    expect(screen.getByText("Octubre 2026")).toBeInTheDocument();
  });

  it("dos clics eligen el rango, en cualquier orden; Limpiar lo vacía", async () => {
    const u = userEvent.setup();
    render(<Rango />);
    await u.click(screen.getByRole("button", { name: "Período" }));
    await u.click(dia(19));
    await u.click(dia(12));
    expect(screen.getByText("Desde 12 nov 2026")).toBeInTheDocument();
    await u.click(dia(19));
    expect(screen.getByText("12 nov – 19 nov 2026")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(dia(12)).not.toHaveClass("es-ini");
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(valor()).toBe("|");
  });

  it("marca con un punto los días con visitas, con una consulta por mes", async () => {
    const u = userEvent.setup();
    render(<Rango />);
    await u.click(screen.getByRole("button", { name: "Período" }));
    await act(async () => {});
    expect(dia(12)).toHaveClass("con-visitas");
    expect(dia(12)).toHaveAccessibleName(/3 visitas/);
    expect(dia(13)).not.toHaveClass("con-visitas");
    expect(fetch).toHaveBeenCalledWith("/api/visitas/actividad?mes=2026-11", expect.anything());
  });
});

describe("DatePicker · modo single", () => {
  it("sin atajos; respeta el mínimo (no permite fechas pasadas) y deja elegir futuras", async () => {
    const u = userEvent.setup();
    render(<Uno minimo="26-11-2026" />);
    await u.click(screen.getByRole("button", { name: "Fecha" }));
    expect(screen.queryByRole("button", { name: "Últimos 7 días" })).not.toBeInTheDocument();
    expect(dia(25)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ver mes siguiente" })).toBeEnabled();
    await u.click(dia(28));
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(valor()).toBe("28-11-2026");
  });

  it("teclado: flechas mueven el foco, Enter elige y Esc cierra devolviendo el foco", async () => {
    const u = userEvent.setup();
    render(<Uno />);
    const campo = screen.getByRole("button", { name: "Fecha" });
    await u.click(campo);
    expect(dia(26)).toHaveFocus();
    await u.keyboard("{ArrowRight}{ArrowDown}");
    expect(dia(4, "diciembre")).toHaveFocus();
    expect(screen.getByText("Diciembre 2026")).toBeInTheDocument();
    await u.keyboard("{ArrowUp}{Enter}");
    expect(screen.getByText("27 nov 2026")).toBeInTheDocument();
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(campo).toHaveFocus();
    expect(valor()).toBe("");
  });
});

function Dias({ desde = "", hasta = "", minimo }: { desde?: string; hasta?: string; minimo?: string }) {
  const [v, setV] = useState({ d: desde, h: hasta });
  return (
    <>
      <DatePicker modo="dias" etiqueta="Cuándo" desde={v.d} hasta={v.h} minimo={minimo} onChange={(d, h) => setV({ d, h })} />
      <output data-testid="valor">{`${v.d}|${v.h}`}</output>
    </>
  );
}

describe("DatePicker · modo dias (agendar: uno o dos días)", () => {
  const campo = () => screen.getByRole("button", { name: /^Cuándo/ });
  const ventana = () => within(screen.getByRole("dialog", { name: "Cuándo" }));
  const pie = () => document.querySelector(".dp-sel")!.textContent;
  async function abrir(props: React.ComponentProps<typeof Dias> = {}) {
    const u = userEvent.setup();
    render(<Dias {...props} />);
    await u.click(campo());
    return u;
  }
  const aplicar = (u: ReturnType<typeof userEvent.setup>) => u.click(ventana().getByRole("button", { name: "Aplicar" }));

  it("explica que se puede elegir uno o dos días y solo ofrece atajos hacia adelante", async () => {
    await abrir();
    expect(campo()).toHaveTextContent("Elige uno o dos días");
    expect(screen.getByRole("dialog", { name: "Cuándo" })).toHaveAccessibleDescription("Elige un día, o dos para un período.");
    const atajos = within(ventana().getByRole("group", { name: "Atajos" })).getAllByRole("button");
    expect(atajos.map((b) => b.textContent)).toEqual(["Hoy", "Mañana", "Próximo lunes", "Próxima semana"]);
    expect(ventana().getByRole("button", { name: "Ver mes siguiente" })).toBeEnabled();
    expect(dia(30)).toBeEnabled();
  });

  it("un clic y Aplicar es ese día: «hasta» vacío y nunca «Desde …»", async () => {
    const u = await abrir();
    await u.click(dia(19));
    expect(pie()).toBe("19 nov 2026");
    expect(ventana().getByText("Aplica para ese día solo, o elige otro para un período.")).toBeInTheDocument();
    expect(dia(19)).toHaveClass("es-uno");
    expect(dia(19).getAttribute("aria-label")).toBe("19 de noviembre de 2026");
    await aplicar(u);
    expect(valor()).toBe("19-11-2026|");
    expect(campo()).toHaveTextContent("19 nov 2026");
    expect(campo()).not.toHaveTextContent("Desde");
  });

  it("dos clics son el período entre ambos", async () => {
    const u = await abrir();
    await u.click(dia(12));
    await u.click(dia(19));
    expect(pie()).toBe("12 nov – 19 nov 2026");
    expect(dia(12).getAttribute("aria-label")).toMatch(/, inicio$/);
    expect(dia(15)).toHaveClass("es-dentro");
    expect(dia(19).getAttribute("aria-label")).toMatch(/, término$/);
    await aplicar(u);
    expect(valor()).toBe("12-11-2026|19-11-2026");
    expect(campo()).toHaveTextContent("12 nov – 19 nov 2026");
  });

  it("si el segundo día es anterior al primero, se ordenan (también en la vista previa)", async () => {
    const u = await abrir();
    await u.click(dia(19));
    await u.hover(dia(12));
    expect(dia(12)).toHaveClass("es-ini");
    expect(dia(19)).toHaveClass("es-fin");
    await u.click(dia(12));
    expect(pie()).toBe("12 nov – 19 nov 2026");
    await aplicar(u);
    expect(valor()).toBe("12-11-2026|19-11-2026");
  });

  it("el mismo día dos veces es un solo día, y el clic siguiente vuelve a empezar", async () => {
    const u = await abrir();
    await u.click(dia(19));
    await u.click(dia(19));
    expect(pie()).toBe("19 nov 2026");
    await u.click(dia(23));
    expect(pie()).toBe("23 nov 2026");
    expect(dia(19)).not.toHaveClass("es-ini");
    await u.click(dia(23));
    await aplicar(u);
    expect(valor()).toBe("23-11-2026|");
  });

  it("con un período anterior al mínimo, Aplicar sin tocar lo conserva y un clic nuevo lo reemplaza", async () => {
    const u = await abrir({ desde: "12-11-2026", hasta: "19-11-2026", minimo: "26-11-2026" });
    expect(pie()).toBe("12 nov – 19 nov 2026");
    await aplicar(u);
    expect(valor()).toBe("12-11-2026|19-11-2026");
    await u.click(campo());
    await u.click(ventana().getByRole("button", { name: "Ver mes siguiente" }));
    await u.click(dia(2, "diciembre"));
    expect(pie()).toBe("2 dic 2026");
    await aplicar(u);
    expect(valor()).toBe("02-12-2026|");
  });

  it("un día ya puesto cuenta como elección completa: un clic lo cambia, no arma un período", async () => {
    const u = await abrir({ desde: "26-11-2026" });
    await u.click(dia(28));
    expect(pie()).toBe("28 nov 2026");
    await aplicar(u);
    expect(valor()).toBe("28-11-2026|");
  });

  it("«Próxima semana» marca de lunes a viernes; Limpiar y Aplicar vacían", async () => {
    const u = await abrir({ minimo: "26-11-2026" });
    await u.click(ventana().getByRole("button", { name: "Próxima semana" }));
    expect(pie()).toBe("30 nov – 4 dic 2026");
    expect(ventana().getByRole("button", { name: "Próxima semana" })).toHaveAttribute("aria-pressed", "true");
    await aplicar(u);
    expect(valor()).toBe("30-11-2026|04-12-2026");
    await u.click(campo());
    await u.click(ventana().getByRole("button", { name: "Limpiar" }));
    expect(pie()).toBe("Sin fecha");
    await aplicar(u);
    expect(valor()).toBe("|");
  });

  it("teclado: no entra en días bajo el mínimo, dos Enter arman el período y Esc devuelve el foco", async () => {
    const u = await abrir({ minimo: "26-11-2026" });
    expect(dia(25)).toBeDisabled();
    expect(dia(26)).toHaveFocus();
    await u.keyboard("{ArrowLeft}");
    expect(dia(26)).toHaveFocus();
    await u.keyboard("{Enter}{ArrowRight}{ArrowRight}{Enter}");
    expect(pie()).toBe("26 nov – 28 nov 2026");
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(campo()).toHaveFocus();
    expect(valor()).toBe("|");
  });

  it("el Tab da la vuelta dentro de la ventana y no llega a quien la contiene", async () => {
    const afuera = vi.fn();
    const u = userEvent.setup();
    render(
      <div onKeyDown={(e) => afuera(e.key)}>
        <Dias />
      </div>
    );
    await u.click(campo());
    const primero = ventana().getByRole("button", { name: "Hoy" });
    const ultimo = ventana().getByRole("button", { name: "Aplicar" });
    ultimo.focus();
    await u.tab();
    expect(primero).toHaveFocus();
    await u.tab({ shift: true });
    expect(ultimo).toHaveFocus();
    expect(afuera).not.toHaveBeenCalledWith("Tab");
  });
});

describe("textoPeriodo", () => {
  it("da el rango en el formato del sistema", () => {
    expect(textoPeriodo("2026-11-12", "2026-11-19")).toBe("12 nov – 19 nov 2026");
    expect(textoPeriodo("2025-12-20", "2026-01-05")).toBe("20 dic 2025 – 5 ene 2026");
    expect(textoPeriodo("2026-11-12", "2026-11-12")).toBe("12 nov 2026");
    expect(textoPeriodo("", "")).toBe("");
  });
});
