import { beforeEach, describe, expect, it, vi } from "vitest";

// El margen de días dentro de un lote (lib/data/visitas-lote.ts), con la capa de datos simulada.
const datos = vi.hoisted(() => ({
  editarVisita: vi.fn(),
  getVisitaCompletaPorFolio: vi.fn(),
  reprogramarVisita: vi.fn(),
  VisitaNoEditable: class extends Error {},
}));
vi.mock("@/lib/data/visitas", () => datos);
vi.mock("@/lib/data/sql", () => ({ enTransaccion: (f: (ej: unknown) => unknown) => f({}) }));

import { modificarVisita } from "@/lib/data/visitas-lote";
import type { CambiosVisita } from "@/lib/contratos/visitas";

function visita(extra: Record<string, unknown> = {}) {
  datos.getVisitaCompletaPorFolio.mockResolvedValue({
    estado: "PROGRAMADA",
    clienteId: 1,
    sucursalId: 2,
    tecnicoId: 3,
    tecnicoAyudanteId: null,
    motivoCodigo: "VISITA",
    motivosCodigos: ["VISITA"],
    fechaProgramada: "2026-11-02",
    fechaHasta: "2026-11-06",
    horaProgramada: null,
    trabajoSolicitado: "Revisar",
    indicacionesAcceso: null,
    ...extra,
  });
}
const aplicar = (cambios: CambiosVisita) => modificarVisita("V-1", cambios, 1, []);
const corregida = () => datos.editarVisita.mock.calls[0][1];

beforeEach(() => {
  vi.resetAllMocks();
  datos.editarVisita.mockResolvedValue(true);
  datos.reprogramarVisita.mockResolvedValue(true);
});

describe("modificarVisita · fecha y margen", () => {
  it.each([
    ["el mismo primer día", "2026-11-02"],
    ["un día dentro del margen que tenía", "2026-11-04"],
  ])("un solo día (%s) suelta el margen", async (_, fecha) => {
    visita();
    expect(await aplicar({ fecha, fechaHasta: null })).toBeNull();
    expect(corregida()).toMatchObject({ fechaProgramada: fecha, fechaHasta: null });
  });

  it("dos días reemplazan el margen", async () => {
    visita();
    await aplicar({ fecha: "2026-11-03", fechaHasta: "2026-11-09" });
    expect(corregida()).toMatchObject({ fechaProgramada: "2026-11-03", fechaHasta: "2026-11-09" });
  });

  it("sin tocar la fecha, el margen se conserva", async () => {
    visita();
    await aplicar({ hora: "09:30" });
    expect(corregida()).toMatchObject({ fechaProgramada: "2026-11-02", fechaHasta: "2026-11-06" });
  });

  it("pedir un solo día a una que ya lo es no escribe nada", async () => {
    visita({ fechaHasta: null });
    expect(await aplicar({ fecha: "2026-11-02", fechaHasta: null })).toBeNull();
    expect(datos.editarVisita).not.toHaveBeenCalled();
    expect(datos.reprogramarVisita).not.toHaveBeenCalled();
  });

  it.each([
    ["un día", null],
    ["un período", "2026-11-13"],
  ])("una pendiente con fecha nueva (%s) se reprograma con lo elegido", async (_, fechaHasta) => {
    visita({ estado: "PENDIENTE" });
    expect(await aplicar({ fecha: "2026-11-10", fechaHasta })).toBeNull();
    expect(datos.reprogramarVisita).toHaveBeenCalledWith(expect.objectContaining({ fecha: "2026-11-10", fechaHasta }));
    expect(datos.editarVisita).not.toHaveBeenCalled();
  });

  it("a una completada no se le suelta el margen", async () => {
    visita({ estado: "COMPLETADA" });
    expect((await aplicar({ fecha: "2026-11-02", fechaHasta: null }))?.error).toMatch(/no se le cambia la fecha/);
    expect(datos.editarVisita).not.toHaveBeenCalled();
  });
});
