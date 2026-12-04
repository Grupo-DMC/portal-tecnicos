import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// El calendario de uno o dos días en «Visitas masivas» y en las acciones para múltiples visitas.
const acciones = vi.hoisted(() => ({
  crearVisitasMasivasAction: vi.fn(),
  modificarVisitasAction: vi.fn(),
  cancelarVisitasAdminAction: vi.fn(),
  eliminarVisitasAction: vi.fn(),
  personasDelLocalAction: vi.fn(),
}));
vi.mock("@/app/actions/admin", () => acciones);
vi.mock("@/app/actions/personas-local", () => ({ personasDelLocalAction: acciones.personasDelLocalAction }));
vi.mock("@/app/actions/adjuntos", () => ({
  abrirAdjuntoAction: vi.fn(),
  subirTrozoAdjuntoAction: vi.fn(),
  cerrarAdjuntoAction: vi.fn(),
  borrarAdjuntoAction: vi.fn(),
}));
vi.mock("@/app/actions/maestros", () => ({
  guardarClienteAction: vi.fn(),
  guardarMallAction: vi.fn(),
  guardarMarcaAction: vi.fn(),
  guardarSucursalAction: vi.fn(),
}));

import VisitasLoteDialogo from "@/components/admin/VisitasLoteDialogo";
import VisitasMasivasDialogo from "@/components/admin/VisitasMasivasDialogo";
import { textoPeriodo } from "@/components/ui/DatePicker";
import { hoyISO, sumarDias } from "@/lib/ui/fecha";
import { pintar, visitaFalsa } from "../helpers/componentes";

const REF = {
  permisos: ["visitas.ver", "visitas.crear", "visitas.editar", "visitas.masivo"],
  clientes: [{ id: 1, nombreFantasia: "Cliente Uno", activo: true }],
  sucursales: [{ id: 10, clienteId: 1, nombre: "Tienda Centro", activo: true }],
  tecnicos: [{ id: 100, nombreCompleto: "Ana Pérez", activo: true }],
  motivos: [{ codigo: "VISITA", nombre: "Visita preventiva" }],
  marcas: [],
  cargos: [],
  malls: [],
};
const onHecho = vi.fn();
const onCerrar = vi.fn();
type Usuario = ReturnType<typeof userEvent.setup>;
const manana = () => sumarDias(hoyISO(), 1);
const despues = () => sumarDias(hoyISO(), 4);

/** Abre el calendario del campo `rotulo`, pulsa esos días (AAAA-MM-DD) y aplica. */
async function elegirFecha(u: Usuario, rotulo: string, ...dias: string[]) {
  await u.click(screen.getByLabelText(rotulo));
  const cal = screen.getByRole("dialog", { name: "Elegir fecha" });
  for (const iso of dias) {
    for (let i = 0; i < 3 && !cal.querySelector(`[data-dia="${iso}"]`); i++) {
      await u.click(within(cal).getByRole("button", { name: "Ver mes siguiente" }));
    }
    await u.click(cal.querySelector<HTMLElement>(`[data-dia="${iso}"]`)!);
  }
  await u.click(within(cal).getByRole("button", { name: "Aplicar" }));
}

beforeEach(() => {
  for (const f of [...Object.values(acciones), onHecho, onCerrar]) f.mockReset();
  acciones.personasDelLocalAction.mockResolvedValue([]);
  acciones.modificarVisitasAction.mockResolvedValue({ ok: true, hechas: ["V-A", "V-B"], fallidas: [] });
  acciones.crearVisitasMasivasAction.mockResolvedValue({ ok: true, folios: ["V-9"], fallidas: [] });
});

describe("editar varias visitas: la fecha", () => {
  function abrir() {
    const u = userEvent.setup();
    const visitas = [visitaFalsa({ folio: "V-A", fechaHasta: "2026-11-30" }), visitaFalsa({ folio: "V-B" })];
    pintar(<VisitasLoteDialogo accion="modificar" visitas={visitas} onCerrar={onCerrar} onHecho={onHecho} />, REF as never);
    return u;
  }
  async function enviar(u: Usuario) {
    await u.click(screen.getByRole("button", { name: "Aplicar a 2 visitas" }));
    await waitFor(() => expect(acciones.modificarVisitasAction).toHaveBeenCalled());
    return acciones.modificarVisitasAction.mock.calls[0][0] as { folio: string; cambios: Record<string, unknown> }[];
  }

  it("sin fecha no se cambia ni el día ni el período", async () => {
    const u = abrir();
    expect(screen.getByLabelText("Nueva fecha · para todas")).toHaveTextContent("Sin cambio de fecha");
    await u.click(screen.getByRole("combobox", { name: "Técnico asignado · para todas" }));
    await u.click(screen.getByRole("option", { name: "Ana Pérez" }));
    for (const x of await enviar(u)) expect(x.cambios).toEqual({ tecnicoId: 100 });
  });

  it("un solo día para todas deja cada visita en ese día", async () => {
    const u = abrir();
    await elegirFecha(u, "Nueva fecha · para todas", manana());
    for (const x of await enviar(u)) expect(x.cambios).toEqual({ fecha: manana(), fechaHasta: null });
  });

  it("la fecha propia de una visita gana entera: no hereda el período de arriba", async () => {
    const u = abrir();
    await elegirFecha(u, "Nueva fecha · para todas", manana(), despues());
    expect(screen.getByLabelText("Nueva fecha · para todas")).toHaveTextContent(textoPeriodo(manana(), despues()));
    await u.click(screen.getByRole("button", { name: /^V-B ·/ }));
    expect(screen.getByLabelText("Nueva fecha · solo esta")).toHaveTextContent("Igual que todas");
    await elegirFecha(u, "Nueva fecha · solo esta", despues());
    expect((await enviar(u)).map((x) => x.cambios)).toEqual([
      { fecha: manana(), fechaHasta: despues() },
      { fecha: despues(), fechaHasta: null },
    ]);
  }, 15_000);
});

describe("visitas masivas: la fecha", () => {
  it("un solo calendario: el período elegido va en cada visita de la ruta", async () => {
    const u = userEvent.setup();
    pintar(<VisitasMasivasDialogo onCerrar={onCerrar} onHecho={onHecho} />, REF as never);
    expect(screen.queryByRole("checkbox", { name: "Margen de días" })).toBeNull();
    await elegirFecha(u, "Fecha programada", manana(), despues());
    await u.type(screen.getByLabelText("Qué se necesita hacer · para todos"), "Revisar");
    await u.click(screen.getByRole("combobox", { name: "Agregar sucursal" }));
    await u.click(screen.getByRole("option", { name: /Tienda Centro/ }));
    await u.click(screen.getByRole("button", { name: "Programar visitas" }));
    await waitFor(() => expect(acciones.crearVisitasMasivasAction).toHaveBeenCalled());
    expect(acciones.crearVisitasMasivasAction.mock.calls[0][0][0]).toMatchObject({ fechaProgramada: manana(), fechaHasta: despues() });
  }, 15_000);
});
