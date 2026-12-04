import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({
  crearVisitaAction: vi.fn(),
  editarVisitaAction: vi.fn(),
  problemasSinResolverAction: vi.fn(),
  conflictosAgendaAction: vi.fn(),
  reprogramarVisitaAction: vi.fn(),
  cancelarVisitaAdminAction: vi.fn(),
  eliminarVisitaAction: vi.fn(),
  liberarVisitaAction: vi.fn(),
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

import { textoPeriodo } from "@/components/ui/DatePicker";
import VisitaDialogo, { campoFecha, fechaHastaDe, ReprogramarDialogo } from "@/components/admin/VisitaDialogos";
import { hoyISO, sumarDias } from "@/lib/ui/fecha";
import { pintar, visitaFalsa } from "../helpers/componentes";

const REF = {
  permisos: ["visitas.ver", "visitas.crear"],
  clientes: [
    { id: 1, nombreFantasia: "Cliente Uno", activo: true },
    { id: 2, nombreFantasia: "Cliente Dos", activo: true },
  ],
  sucursales: [
    { id: 10, clienteId: 1, nombre: "Tienda Centro", activo: true },
    { id: 11, clienteId: 1, nombre: "Tienda Norte", activo: true },
    { id: 20, clienteId: 2, nombre: "Tienda Sur", activo: true },
  ],
  tecnicos: [
    { id: 100, nombreCompleto: "Ana Pérez", activo: true },
    { id: 101, nombreCompleto: "Beto Soto", activo: true },
  ],
  motivos: [
    { codigo: "VISITA", nombre: "Visita preventiva" },
    { codigo: "INSTALACION", nombre: "Instalación de las antenas" },
  ],
  cargos: [],
  malls: [],
};

const onHecho = vi.fn();
const onCerrar = vi.fn();

beforeEach(() => {
  for (const f of Object.values(acciones)) f.mockReset();
  onHecho.mockReset();
  onCerrar.mockReset();
  acciones.problemasSinResolverAction.mockResolvedValue({ ok: true, problemas: [] });
  acciones.conflictosAgendaAction.mockResolvedValue({ ok: true, conflictos: [] });
  acciones.personasDelLocalAction.mockResolvedValue([]);
  acciones.crearVisitaAction.mockResolvedValue({ ok: true, folio: "V-9" });
  acciones.editarVisitaAction.mockResolvedValue({ ok: true, folio: "V-1" });
});

function abrir(props: Partial<React.ComponentProps<typeof VisitaDialogo>> = {}, ref: Record<string, unknown> = {}) {
  const u = userEvent.setup();
  const r = pintar(<VisitaDialogo onCerrar={onCerrar} onHecho={onHecho} {...props} />, { ...REF, ...ref } as never);
  return { u, ...r };
}
const dlg = () => within(screen.getByRole("dialog"));

/** Espera a que termine la lectura de problemas de la sucursal (si no, no deja guardar). */
const listoParaGuardar = () => waitFor(() => expect(acciones.problemasSinResolverAction).toHaveBeenCalled());

/** Abre el calendario del campo `rotulo`, pulsa esos días (AAAA-MM-DD) y aplica. */
async function elegirFecha(u: ReturnType<typeof userEvent.setup>, rotulo: string, ...dias: string[]) {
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

async function llenarMinimo(u: ReturnType<typeof userEvent.setup>) {
  await u.type(dlg().getByLabelText("Qué se necesita hacer"), "Revisar las antenas del acceso");
  await listoParaGuardar();
}

describe("Nueva visita (panel)", () => {
  it("parte con el primer cliente, su primera sucursal, el primer técnico y motivo, y fecha de hoy", () => {
    abrir();
    expect(dlg().getByRole("combobox", { name: "Cliente" })).toHaveAttribute("placeholder", "Cliente Uno");
    expect(dlg().getByRole("combobox", { name: "Sucursal" })).toHaveAttribute("placeholder", "Tienda Centro");
    expect(dlg().getByRole("combobox", { name: "Técnico asignado" })).toHaveAttribute("placeholder", "Ana Pérez");
    // La fecha va en el DatePicker: el campo muestra «27 nov 2026».
    expect(dlg().getByLabelText("Fecha programada")).toHaveTextContent(textoPeriodo(hoyISO(), hoyISO()));
    expect(screen.getByText("Nueva visita")).toBeInTheDocument();
  });

  it("cambiar de cliente cambia las sucursales ofrecidas y elige la primera", async () => {
    const { u } = abrir();
    await u.click(dlg().getByRole("combobox", { name: "Cliente" }));
    await u.click(screen.getByRole("option", { name: "Cliente Dos" }));
    expect(dlg().getByRole("combobox", { name: "Sucursal" })).toHaveAttribute("placeholder", "Tienda Sur");
  });

  it("el ayudante no puede ser el técnico asignado (no aparece en su lista)", async () => {
    const { u } = abrir();
    await u.click(dlg().getByRole("combobox", { name: "Técnico ayudante (opcional)" }));
    const opciones = screen.getAllByRole("option").map((o) => o.textContent);
    expect(opciones.some((t) => t?.includes("Ana Pérez"))).toBe(false);
    expect(opciones.some((t) => t?.includes("Beto Soto"))).toBe(true);
    expect(opciones.some((t) => t?.includes("Sin ayudante"))).toBe(true);
  });

  it("programa la visita: envía los datos normalizados, avisa con el folio y cierra", async () => {
    const { u } = abrir();
    await llenarMinimo(u);
    await u.type(dlg().getByLabelText("Responsable de tienda"), "María Soto");
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));

    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalledTimes(1));
    expect(acciones.crearVisitaAction).toHaveBeenCalledWith(
      expect.objectContaining({
        clienteId: 1,
        sucursalId: 10,
        tecnicoId: 100,
        tecnicoAyudanteId: null,
        motivoCodigo: "VISITA",
        motivosCodigos: ["VISITA"],
        fechaProgramada: hoyISO(),
        fechaHasta: null,
        horaProgramada: null,
        trabajoSolicitado: "Revisar las antenas del acceso",
        responsableNombre: "María Soto",
        responsableRut: null,
        avisoProblemas: null,
      })
    );
    await waitFor(() => expect(onHecho).toHaveBeenCalledWith("Visita V-9 programada · Ana Pérez", "V-9"));
    expect(onCerrar).toHaveBeenCalled();
  });

  it("una instalación vuelve la hora obligatoria (y lo dice en la etiqueta)", async () => {
    const { u } = abrir();
    expect(dlg().getByLabelText("Hora de llegada (opcional)")).toBeInTheDocument();
    await u.click(dlg().getByRole("checkbox", { name: /Instalación de las antenas/ }));
    await u.click(dlg().getByRole("checkbox", { name: /Visita preventiva/ }));
    expect(dlg().getByLabelText("Hora de la instalación (obligatoria)")).toBeInTheDocument();

    await llenarMinimo(u);
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    expect(onHecho).toHaveBeenCalledWith("En instalación la hora es obligatoria.");
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
  });

  it("el primer motivo marcado es el principal; todos viajan en la lista", async () => {
    const { u } = abrir();
    await u.click(dlg().getByRole("checkbox", { name: /Instalación de las antenas/ }));
    await llenarMinimo(u);
    await u.type(dlg().getByLabelText("Hora de la instalación (obligatoria)"), "09:30");
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalled());
    const datos = acciones.crearVisitaAction.mock.calls[0][0];
    expect(datos.motivoCodigo).toBe("VISITA");
    expect(datos.motivosCodigos).toEqual(["VISITA", "INSTALACION"]);
    expect(datos.horaProgramada).toBe("09:30");
  });

  it("sin ningún motivo marcado no se guarda", async () => {
    const { u } = abrir();
    await u.click(dlg().getByRole("checkbox", { name: /Visita preventiva/ }));
    await llenarMinimo(u);
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    expect(onHecho).toHaveBeenCalledWith("Marca al menos un motivo de la visita.");
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
  });

  it("un RUT a medio escribir o con dígito verificador malo no se guarda", async () => {
    const { u } = abrir();
    await llenarMinimo(u);
    await u.type(dlg().getByLabelText("RUT del responsable"), "11.111.111-9");
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    expect(onHecho.mock.calls[0][0]).toMatch(/dígito verificador|RUT/);
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
  });

  it("un solo calendario: sin casilla de margen ni segundo campo, y dos días arman el período", async () => {
    const { u } = abrir();
    expect(dlg().queryByRole("checkbox", { name: "Margen de días" })).toBeNull();
    expect(dlg().queryByLabelText("Hasta")).toBeNull();
    expect(dlg().getByText("Un día, o dos para un período.")).toBeInTheDocument();
    await llenarMinimo(u);
    const [a, b] = [sumarDias(hoyISO(), 1), sumarDias(hoyISO(), 5)];
    await elegirFecha(u, "Fecha programada", b, a);
    expect(dlg().getByLabelText("Fecha programada")).toHaveTextContent(textoPeriodo(a, b));
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalled());
    expect(acciones.crearVisitaAction.mock.calls[0][0]).toMatchObject({ fechaProgramada: a, fechaHasta: b });
  }, 15_000);

  it("sin fecha (Limpiar y Aplicar) no se guarda", async () => {
    const { u } = abrir();
    await llenarMinimo(u);
    await u.click(dlg().getByLabelText("Fecha programada"));
    const cal = screen.getByRole("dialog", { name: "Elegir fecha" });
    await u.click(within(cal).getByRole("button", { name: "Limpiar" }));
    await u.click(within(cal).getByRole("button", { name: "Aplicar" }));
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    expect(onHecho).toHaveBeenCalledWith("Elige la fecha programada.");
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
  });

  it("Esc en el calendario lo cierra sin cerrar el diálogo", async () => {
    const { u } = abrir();
    await u.click(dlg().getByLabelText("Fecha programada"));
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Elegir fecha" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Nueva visita" })).toBeInTheDocument();
    expect(onCerrar).not.toHaveBeenCalled();
  });

  it("si el servidor rechaza, muestra su mensaje y no cierra el diálogo", async () => {
    acciones.crearVisitaAction.mockResolvedValue({ ok: false, error: "El ayudante no puede ser el mismo técnico asignado." });
    const { u } = abrir();
    await llenarMinimo(u);
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(onHecho).toHaveBeenCalledWith("El ayudante no puede ser el mismo técnico asignado."));
    expect(onCerrar).not.toHaveBeenCalled();
    expect(dlg().getByLabelText("Qué se necesita hacer")).toHaveValue("Revisar las antenas del acceso");
  });
});

describe("alerta de agenda al agendar", () => {
  it("avisa cuando el mismo técnico ya tiene ese local el mismo día", async () => {
    acciones.conflictosAgendaAction.mockResolvedValue({
      ok: true,
      conflictos: [
        { tipo: "MISMO_TECNICO", alcance: "LOCAL", folio: "V-0100", estado: "PROGRAMADA", tecnico: "Ana", ayudante: null, cliente: "Cliente", sucursal: "Local 1", mall: null, repetidos: ["Ana"] },
      ],
    });
    abrir();
    expect(await screen.findByText(/posible trabajo duplicado/)).toBeInTheDocument();
    expect(screen.getByText(/Ana ya tiene agendado este local/)).toBeInTheDocument();
  });

  it("avisa cuando otros técnicos van al mismo mall sin ser ayudantes uno del otro", async () => {
    acciones.conflictosAgendaAction.mockResolvedValue({
      ok: true,
      conflictos: [
        { tipo: "OTRO_TECNICO", alcance: "MALL", folio: "V-0101", estado: "PROGRAMADA", tecnico: "Luis", ayudante: null, cliente: "Cliente", sucursal: "Local 2", mall: "Mall Sur", repetidos: [] },
      ],
    });
    abrir();
    expect(await screen.findByText(/Otros técnicos van al mismo local o mall/)).toBeInTheDocument();
    expect(screen.getByText(/mismo mall \(Mall Sur\)/)).toBeInTheDocument();
  });
});

describe("aviso de problemas sin resolver al agendar", () => {
  const problemas = [
    { id: 7, tipo: "Antena no detecta", estadoNombre: "Abierto", folio: "V-0003", creadoEn: "2026-10-01T10:00:00", descripcion: "No suena", agendadoEn: null },
    { id: 8, tipo: "Cable dañado", estadoNombre: "Abierto", folio: "V-0004", creadoEn: "2026-10-02T10:00:00", descripcion: null, agendadoEn: null },
  ];

  beforeEach(() => acciones.problemasSinResolverAction.mockResolvedValue({ ok: true, problemas }));

  it("muestra los problemas y pide responder antes de guardar", async () => {
    const { u } = abrir();
    expect(await screen.findByText("Esta sucursal tiene 2 problemas sin resolver")).toBeInTheDocument();
    await u.type(dlg().getByLabelText("Qué se necesita hacer"), "Revisar");
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    expect(onHecho).toHaveBeenCalledWith("Esta sucursal tiene problemas sin resolver: responde si la visita es para resolverlos.");
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
  });

  it("«Sí, para resolverlos» exige marcar cuáles; con la elección se envía la respuesta", async () => {
    const { u } = abrir();
    await screen.findByText("Esta sucursal tiene 2 problemas sin resolver");
    await u.type(dlg().getByLabelText("Qué se necesita hacer"), "Revisar");
    await u.click(screen.getByRole("radio", { name: "Sí, para resolverlos" }));
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    expect(onHecho).toHaveBeenCalledWith("Marca qué problema va a resolver la visita.");

    await u.click(screen.getByRole("checkbox", { name: /Antena no detecta/ }));
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalled());
    expect(acciones.crearVisitaAction.mock.calls[0][0].avisoProblemas).toEqual({ respuesta: "RESUELVE", avisados: [7, 8], elegidos: [7] });
  });

  it("«No, es por otra cosa» se guarda sin vincular problemas", async () => {
    const { u } = abrir();
    await screen.findByText("Esta sucursal tiene 2 problemas sin resolver");
    await u.type(dlg().getByLabelText("Qué se necesita hacer"), "Revisar");
    await u.click(screen.getByRole("radio", { name: "No, es por otra cosa" }));
    await u.click(dlg().getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalled());
    expect(acciones.crearVisitaAction.mock.calls[0][0].avisoProblemas).toEqual({ respuesta: "OTRA_COSA", avisados: [7, 8], elegidos: [] });
  });

  it("al corregir una visita ya creada no se vuelve a preguntar", async () => {
    abrir({ visita: visitaFalsa({ folio: "V-1" }) });
    await waitFor(() => expect(acciones.problemasSinResolverAction).not.toHaveBeenCalled());
    expect(screen.queryByText(/problemas sin resolver/)).toBeNull();
  });
});

describe("Editar visita", () => {
  it("abre con los datos de la visita y guarda con editarVisitaAction", async () => {
    const visita = visitaFalsa({
      folio: "V-0042",
      clienteId: 1,
      sucursalId: 11,
      tecnicoId: 101,
      tecnicoAyudanteId: 100,
      fechaProgramada: "2026-11-03",
      horaProgramada: "10:15",
      trabajoSolicitado: "Calibrar antenas",
      responsableNombre: "Pedro",
    });
    const { u } = abrir({ visita });
    expect(screen.getByText("Editar visita V-0042")).toBeInTheDocument();
    expect(dlg().getByRole("combobox", { name: "Sucursal" })).toHaveAttribute("placeholder", "Tienda Norte");
    expect(dlg().getByLabelText("Fecha programada")).toHaveTextContent("3 nov 2026");
    expect(dlg().getByLabelText("Qué se necesita hacer")).toHaveValue("Calibrar antenas");

    await u.click(dlg().getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(acciones.editarVisitaAction).toHaveBeenCalledTimes(1));
    expect(acciones.editarVisitaAction).toHaveBeenCalledWith(
      "V-0042",
      expect.objectContaining({ sucursalId: 11, tecnicoId: 101, tecnicoAyudanteId: 100, fechaProgramada: "2026-11-03", horaProgramada: "10:15", avisoProblemas: null })
    );
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
  });

  it("una visita pasada con margen abre con su período y guardar sin tocar la fecha lo conserva", async () => {
    const { u } = abrir({ visita: visitaFalsa({ folio: "V-1", fechaProgramada: "2020-11-02", fechaHasta: "2020-11-06" }) });
    expect(dlg().getByLabelText("Fecha programada")).toHaveTextContent("2 nov – 6 nov 2020");
    await u.click(dlg().getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(acciones.editarVisitaAction).toHaveBeenCalled());
    expect(acciones.editarVisitaAction.mock.calls[0][1]).toMatchObject({ fechaProgramada: "2020-11-02", fechaHasta: "2020-11-06" });
  });

  it("elegir un solo día en una visita con margen la deja en ese día", async () => {
    const dia = sumarDias(hoyISO(), 1);
    const { u } = abrir({ visita: visitaFalsa({ folio: "V-1", fechaProgramada: hoyISO(), fechaHasta: sumarDias(hoyISO(), 4) }) });
    await elegirFecha(u, "Fecha programada", dia);
    await u.click(dlg().getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(acciones.editarVisitaAction).toHaveBeenCalled());
    expect(acciones.editarVisitaAction.mock.calls[0][1]).toMatchObject({ fechaProgramada: dia, fechaHasta: null });
  });
});

describe("Reprogramar", () => {
  beforeEach(() => acciones.reprogramarVisitaAction.mockResolvedValue({ ok: true, folio: "V-1" }));
  function reprogramar(extra: Record<string, unknown>) {
    const u = userEvent.setup();
    const visita = visitaFalsa({ folio: "V-1", estado: "PENDIENTE", motivosCodigos: ["VISITA"], ...extra });
    pintar(<ReprogramarDialogo visita={visita} onCerrar={onCerrar} onHecho={onHecho} />, REF as never);
    return u;
  }
  async function guardar(u: ReturnType<typeof userEvent.setup>) {
    await listoParaGuardar();
    await u.click(dlg().getByRole("button", { name: "Reprogramar visita" }));
    await waitFor(() => expect(acciones.reprogramarVisitaAction).toHaveBeenCalled());
    return acciones.reprogramarVisitaAction.mock.calls[0][0];
  }

  it("con la fecha y el margen ya pasados propone hoy, un solo día", async () => {
    const u = reprogramar({ fechaProgramada: "2020-11-02", fechaHasta: "2020-11-06" });
    expect(dlg().getByLabelText("Nueva fecha")).toHaveTextContent(textoPeriodo(hoyISO(), hoyISO()));
    expect(await guardar(u)).toMatchObject({ fecha: hoyISO(), fechaHasta: null });
  });

  it("un margen en marcha conserva lo que queda por delante", async () => {
    const fin = sumarDias(hoyISO(), 3);
    const u = reprogramar({ fechaProgramada: "2020-11-02", fechaHasta: fin });
    expect(await guardar(u)).toMatchObject({ fecha: hoyISO(), fechaHasta: fin });
  });

  it("se puede reprogramar para un período, y el aviso lo dice", async () => {
    const [a, b] = [sumarDias(hoyISO(), 2), sumarDias(hoyISO(), 4)];
    const u = reprogramar({ fechaProgramada: "2020-11-02" });
    await elegirFecha(u, "Nueva fecha", a, b);
    expect(await guardar(u)).toMatchObject({ fecha: a, fechaHasta: b });
    await waitFor(() => expect(onHecho).toHaveBeenCalledWith(expect.stringMatching(/^Reprogramada entre el .+ y el /)));
  }, 15_000);
});

describe("helpers del formulario de visita", () => {
  it("campoFecha: un solo campo que escribe `fecha` y `fechaHasta`", () => {
    expect(campoFecha({ minimo: "2026-11-02" })).toMatchObject({ k: "fecha", kHasta: "fechaHasta", tipo: "dias", minimo: "2026-11-02" });
  });

  it("fechaHastaDe: solo un último día posterior al primero", () => {
    expect(fechaHastaDe({ fecha: "2026-11-02", fechaHasta: "2026-11-05" })).toBe("2026-11-05");
    expect(fechaHastaDe({ fecha: "2026-11-02", fechaHasta: "2026-11-02" })).toBeNull();
    expect(fechaHastaDe({ fecha: "2026-11-02", fechaHasta: "" })).toBeNull();
  });
});
