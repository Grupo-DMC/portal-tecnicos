import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({
  crearVisitaAction: vi.fn(),
  problemasSinResolverAction: vi.fn(),
  conflictosAgendaAction: vi.fn(),
  personasDelLocalAction: vi.fn(),
}));
vi.mock("@/app/actions/admin", () => acciones);
vi.mock("@/app/actions/personas-local", () => ({ personasDelLocalAction: acciones.personasDelLocalAction }));
vi.mock("@/app/actions/adjuntos", () => ({
  abrirAdjuntoAction: vi.fn(),
  subirTrozoAdjuntoAction: vi.fn(),
  cerrarAdjuntoAction: vi.fn(),
}));

vi.mock("@/app/actions/maestros", () => ({
  guardarClienteAction: vi.fn(),
  guardarMallAction: vi.fn(),
  guardarMarcaAction: vi.fn(),
  guardarSucursalAction: vi.fn(),
}));

import NuevaVisitaHoja, { esInstalacion, motivoDeSucursal, motivoPorDefecto, precargaDeProblema } from "@/components/admin/NuevaVisitaHoja";
import { guardarClienteAction, guardarMallAction, guardarSucursalAction } from "@/app/actions/maestros";
import { textoPeriodo } from "@/components/ui/DatePicker";
import { hoyISO, sumarDias } from "@/lib/ui/fecha";
import { pintar } from "../helpers/componentes";
import type { CatalogoMotivo } from "@/lib/types";

const MOTIVOS = [
  { id: 1, codigo: "VISITA", nombre: "Visita preventiva", orden: 1, activo: true, seccion: "Antenas de seguridad", seccionOrden: 1 },
  { id: 2, codigo: "CAL", nombre: "Visita de calibración", orden: 2, activo: true, seccion: "Antenas de seguridad", seccionOrden: 1 },
  { id: 3, codigo: "INST", nombre: "Instalacion de antenas", orden: 3, activo: true, seccion: "Antenas de seguridad", seccionOrden: 1 },
  { id: 4, codigo: "REV", nombre: "Revisión de condiciones local", orden: 4, activo: true, seccion: "Antenas de seguridad", seccionOrden: 1 },
  { id: 5, codigo: "CONT", nombre: "Calibración de contadores de personas", orden: 5, activo: true, seccion: "Contadores de personas", seccionOrden: 2 },
] satisfies CatalogoMotivo[];

const REF = {
  permisos: ["visitas.ver", "visitas.crear"],
  clientes: [{ id: 1, nombreFantasia: "Cliente Uno", activo: true }],
  malls: [{ id: 7, nombre: "Mall Siete", activo: true }],
  sucursales: [
    { id: 10, clienteId: 1, mallId: null, nombre: "Tienda Centro", activo: true },
    { id: 11, clienteId: 1, mallId: 7, nombre: "Tienda Mall", activo: true },
  ],
  tecnicos: [
    { id: 100, nombreCompleto: "Ana Pérez", activo: true },
    { id: 101, nombreCompleto: "Beto Soto", activo: true },
  ],
  motivos: MOTIVOS,
  cargos: [{ id: 1, nombre: "Jefe de tienda" }],
};

const onHecho = vi.fn();
const onCerrar = vi.fn();
const onAviso = vi.fn();

beforeEach(() => {
  for (const f of [...Object.values(acciones), onHecho, onCerrar, onAviso]) f.mockReset();
  acciones.problemasSinResolverAction.mockResolvedValue({ ok: true, problemas: [] });
  acciones.conflictosAgendaAction.mockResolvedValue({ ok: true, conflictos: [] });
  acciones.personasDelLocalAction.mockResolvedValue([]);
  acciones.crearVisitaAction.mockResolvedValue({ ok: true, folio: "V-2026-00009" });
});

function abrir(props: Partial<React.ComponentProps<typeof NuevaVisitaHoja>> = {}, referencias: Record<string, unknown> = {}) {
  const u = userEvent.setup();
  pintar(<NuevaVisitaHoja onCerrar={onCerrar} onAviso={onAviso} onHecho={onHecho} {...props} />, { ...REF, ...referencias } as never);
  return u;
}
/** Abre una lista desplegable y elige la opción por su nombre (como lo haría una persona). */
async function elegir(u: ReturnType<typeof userEvent.setup>, campo: string, opcion: string) {
  await u.click($(campo));
  await u.click(screen.getByRole("option", { name: opcion }));
}
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const listo = () => waitFor(() => expect(acciones.problemasSinResolverAction).toHaveBeenCalled());

describe("reglas de la demo", () => {
  it("isInstall: «instal» cuenta, salvo «des instal», «re instal» y «reinstal»", () => {
    expect(esInstalacion(["Instalacion de antenas"])).toBe(true);
    expect(esInstalacion(["Instalación de contadores de personas"])).toBe(true);
    expect(esInstalacion(["Des Instalacion de antenas"])).toBe(false);
    expect(esInstalacion(["Re Instalacion de antenas"])).toBe(false);
    expect(esInstalacion(["Reinstalación de contadores"])).toBe(false);
    expect(esInstalacion(["Visita preventiva"])).toBe(false);
  });

  it("parte con «Visita de calibración»; desde una sucursal sin plan, con «Revisión de condiciones local»", () => {
    expect(motivoPorDefecto(MOTIVOS)).toEqual(["CAL"]);
    expect(motivoDeSucursal(MOTIVOS, true)).toEqual(["CAL"]);
    expect(motivoDeSucursal(MOTIVOS, false)).toEqual(["REV"]);
  });

  it("desde un problema: «Visita para resolver», con la sucursal, el técnico y el problema vinculado", () => {
    const p = precargaDeProblema(
      { problemaId: 5, folio: "V-1", clienteId: 1, sucursalId: 10, tipoCodigo: "X", tipoNombre: "Antena no detecta", descripcion: "Lado izquierdo", solucion: null },
      MOTIVOS,
      101
    );
    expect(p).toMatchObject({ sucursalId: 10, tecnicoId: 101, motivos: ["REV"], titulo: "Visita para resolver", problemaOrigenId: 5 });
    expect(p.trabajo).toBe('Resolver problema levantado en V-1: Antena no detecta. El técnico anotó: "Lado izquierdo".');
  });
});

describe("Nueva visita (hoja de la demo)", () => {
  it("abre sin subtítulo, sin números y con las filas plegables cerradas", () => {
    abrir();
    expect(screen.getByRole("heading", { name: "Nueva visita" })).toBeInTheDocument();
    expect(document.querySelector(".m-sub")).toBeNull();
    expect(($("#nvContacto") as HTMLDetailsElement).open).toBe(false);
    expect(screen.getByRole("checkbox", { name: /Visita de calibración/ })).toBeChecked();
    expect(screen.getByText("Principal")).toBeInTheDocument();
    expect($("#nvHoraLbl").textContent).toBe("Hora de llegada (opcional)");
    expect(screen.getByText("Contadores de personas").closest("button")).toHaveAttribute("aria-expanded", "false");
  });

  it("un grupo con motivos marcados no se pliega y lo avisa", async () => {
    const u = abrir();
    await u.click(screen.getByText("Antenas de seguridad"));
    expect(onAviso).toHaveBeenCalledWith("Este grupo tiene motivos marcados; se mantiene abierto.");
    expect(screen.getByText("Antenas de seguridad").closest("button")).toHaveAttribute("aria-expanded", "true");
  });

  it("la hora se vuelve obligatoria en vivo al marcar una instalación", async () => {
    const u = abrir();
    await u.click(screen.getByRole("checkbox", { name: /Instalacion de antenas/ }));
    expect($("#nvHoraLbl").textContent).toBe("Hora de llegada");
    await u.click(screen.getByRole("checkbox", { name: /Instalacion de antenas/ }));
    expect($("#nvHoraLbl").textContent).toBe("Hora de llegada (opcional)");
  });

  /** Pulsa esos días en el calendario de «Fecha» y aplica. */
  async function elegirFecha(u: ReturnType<typeof userEvent.setup>, ...dias: string[]) {
    await u.click($("#nvFecha"));
    const cal = screen.getByRole("dialog", { name: "Elegir fecha" });
    for (const iso of dias) {
      for (let i = 0; i < 3 && !cal.querySelector(`[data-dia="${iso}"]`); i++) {
        await u.click(within(cal).getByRole("button", { name: "Ver mes siguiente" }));
      }
      await u.click(cal.querySelector<HTMLElement>(`[data-dia="${iso}"]`)!);
    }
    await u.click(within(cal).getByRole("button", { name: "Aplicar" }));
  }

  it("la fecha es un solo calendario: dos días son el período y viajan los dos", async () => {
    const u = abrir();
    await listo();
    expect(document.querySelector("#nvMargen, #nvHasta")).toBeNull();
    expect($("#nvFecha")).toHaveTextContent(textoPeriodo(hoyISO(), hoyISO()));
    expect($("#nvFechaAyuda").textContent).toBe("Un día, o dos para un período.");
    const [a, b] = [sumarDias(hoyISO(), 1), sumarDias(hoyISO(), 4)];
    await elegirFecha(u, a, b);
    expect($("#nvFecha")).toHaveTextContent(textoPeriodo(a, b));
    await u.type($("#nvNecesita"), "Calibrar");
    await u.click(screen.getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalledWith(expect.objectContaining({ fechaProgramada: a, fechaHasta: b })));
  }, 15_000);

  it("sin fecha marca el error en el campo y no envía; Esc en el calendario no cierra el panel", async () => {
    const u = abrir();
    await u.click($("#nvFecha"));
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Elegir fecha" })).toBeNull();
    expect(onCerrar).not.toHaveBeenCalled();
    await u.click($("#nvFecha"));
    const cal = screen.getByRole("dialog", { name: "Elegir fecha" });
    await u.click(within(cal).getByRole("button", { name: "Limpiar" }));
    await u.click(within(cal).getByRole("button", { name: "Aplicar" }));
    await u.click(screen.getByRole("button", { name: "Programar visita" }));
    expect($("#nvFechaMsg").textContent).toBe("Elige la fecha programada.");
    expect($("#nvFecha")).toHaveAttribute("data-invalido", "true");
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
  });

  it("envía el RUT formateado, el teléfono con +56 y, de un solo día, sin fecha límite", async () => {
    const u = abrir();
    await listo();
    await u.type($("#nvNecesita"), "Calibrar");
    await u.click($("#nvContacto summary"));
    await u.type($("#nvResp"), "María Soto");
    await elegir(u, "#nvCargo", "Jefe de tienda");
    await u.type($("#nvRut"), "123456785");
    await u.tab();
    expect(($("#nvRut") as HTMLInputElement).value).toBe("12.345.678-5");
    await u.type($("#nvTel"), "2 2345 6789");
    await u.click(screen.getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalledTimes(1));
    expect(acciones.crearVisitaAction).toHaveBeenCalledWith(
      expect.objectContaining({
        clienteId: 1,
        sucursalId: 10,
        tecnicoId: 100,
        motivoCodigo: "CAL",
        motivosCodigos: ["CAL"],
        fechaProgramada: hoyISO(),
        fechaHasta: null,
        trabajoSolicitado: "Calibrar",
        responsableNombre: "María Soto",
        responsableRut: "12.345.678-5",
        responsableTelefono: "+56 2 2345 6789",
        responsableCargo: "Jefe de tienda",
        problemaOrigenId: null,
      })
    );
    const [d, m, a] = hoyISO().split("-").reverse();
    await waitFor(() => expect(onHecho).toHaveBeenCalledWith(`Visita V-2026-00009 programada para Ana Pérez el ${d}/${m}/${a}.`, "V-2026-00009"));
    expect(onCerrar).toHaveBeenCalled();
  }, 15_000);

  it("con errores no envía, marca cada campo y abre el contacto si el error está adentro", async () => {
    const u = abrir();
    await u.click(screen.getByRole("checkbox", { name: /Visita de calibración/ }));
    await elegir(u, "#nvAyu", "Ana Pérez");
    await u.click($("#nvContacto summary"));
    await u.type($("#nvTel"), "123");
    await u.click($("#nvContacto summary"));
    await u.click(screen.getByRole("button", { name: "Programar visita" }));
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
    expect(($("#nvContacto") as HTMLDetailsElement).open).toBe(true);
    expect($("#nvMotMsg").textContent).toBe("Marca al menos un motivo.");
    expect($("#nvAyuMsg").textContent).toBe("El ayudante debe ser otro técnico.");
    expect($("#nvNecesitaMsg").textContent).toBe("Escribe qué hay que hacer.");
    expect($("#nvTelMsg").textContent).toBe("Escribe los 9 dígitos que van después de +56 (ej.: 9 1234 5678 o 2 2345 6789).");
    expect($("#nvAyu")).toHaveAttribute("aria-invalid", "true");
    expect($("#nvTel")).toHaveAttribute("aria-invalid", "true");
  });

  it("«Buscar por mall» lista malls y las tiendas de ese mall", async () => {
    const u = abrir();
    await u.click($("#nvByMall"));
    expect($("#nvClienteLbl").textContent).toBe("Mall");
    expect($("#nvCliente")).toHaveValue("Mall Siete");
    expect($("#nvSuc")).toHaveValue("Cliente Uno, Tienda Mall");
  });

  it("precarga desde una sucursal: título, motivo y el contacto abierto con su nombre", () => {
    abrir({ precarga: { sucursalId: 11, motivos: ["REV"], titulo: "Nueva visita a Tienda Mall", contacto: { nombre: "Rosa Díaz", cargo: "Jefe de tienda" } } });
    expect(screen.getByRole("heading", { name: "Nueva visita a Tienda Mall" })).toBeInTheDocument();
    expect($("#nvSuc")).toHaveValue("Tienda Mall");
    expect(screen.getByRole("checkbox", { name: /Revisión de condiciones local/ })).toBeChecked();
    expect(($("#nvContacto") as HTMLDetailsElement).open).toBe(true);
    expect($("#nvContactoSum").textContent).toBe("Rosa Díaz");
    expect($("#nvCargo")).toHaveValue("Jefe de tienda");
  });

  it("todas las listas se filtran al escribir, sin importar tildes ni mayúsculas", async () => {
    const u = abrir();
    await u.click($("#nvTec"));
    await u.type($("#nvTec"), "BETO");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await u.click(screen.getByRole("option", { name: "Beto Soto" }));
    expect($("#nvTec")).toHaveValue("Beto Soto");

    await u.click($("#nvAyu"));
    await u.type($("#nvAyu"), "perez");
    expect(screen.getByRole("option")).toHaveTextContent("Ana Pérez");
    await u.click(screen.getByRole("option"));
    expect($("#nvAyu")).toHaveValue("Ana Pérez");

    await u.click($("#nvContacto summary"));
    await u.click($("#nvCargo"));
    await u.type($("#nvCargo"), "JEFE");
    expect(screen.getByRole("option")).toHaveTextContent("Jefe de tienda");
    await u.click($("#nvPersona"));
    await u.type($("#nvPersona"), "otra");
    expect(screen.getByRole("option")).toHaveTextContent("Escribir otra persona");
  });

  it("un técnico elegido buscando en la lista es el que se envía", async () => {
    const u = abrir();
    await listo();
    await u.click($("#nvTec"));
    await u.type($("#nvTec"), "beto");
    await u.click(screen.getByRole("option", { name: "Beto Soto" }));
    await u.type($("#nvNecesita"), "Calibrar");
    await u.click(screen.getByRole("button", { name: "Programar visita" }));
    await waitFor(() => expect(acciones.crearVisitaAction).toHaveBeenCalledWith(expect.objectContaining({ tecnicoId: 101 })));
  });

  it("sin permisos de crear no ofrece «Agregar … nuevo» en cliente ni en sucursal", async () => {
    const u = abrir();
    await u.click($("#nvCliente"));
    expect(screen.queryByRole("option", { name: /Agregar/ })).toBeNull();
    await u.click($("#nvSuc"));
    expect(screen.queryByRole("option", { name: /Agregar/ })).toBeNull();
  });

  it("Esc cierra el panel", async () => {
    const u = abrir();
    await u.keyboard("{Escape}");
    expect(onCerrar).toHaveBeenCalled();
  });

  it("Esc con una lista abierta cierra solo la lista, no el panel", async () => {
    const u = abrir();
    await u.click($("#nvTec"));
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onCerrar).not.toHaveBeenCalled();
  });
});

describe("Nueva visita: agregar cliente, sucursal y mall desde las listas", () => {
  const PERMISOS = ["visitas.ver", "visitas.crear", "clientes.crear", "sucursales.crear", "malls.crear"];
  const MARCAS = [{ id: 5, clienteId: 1, nombre: "Marca Uno", activo: true }];

  it("«Agregar cliente nuevo»: lo crea, queda elegido, deja la sucursal por elegir y no pierde lo escrito", async () => {
    vi.mocked(guardarClienteAction).mockResolvedValue({ ok: true, id: 2 } as never);
    const u = abrir({}, { permisos: PERMISOS });
    await u.type($("#nvNecesita"), "Calibrar");
    await u.click($("#nvCliente"));
    await u.click(screen.getByRole("option", { name: "Agregar cliente nuevo" }));
    const dialogo = await screen.findByRole("dialog", { name: "Nuevo cliente" });
    await u.type(within(dialogo).getByLabelText("Razón social"), "Empresa Nueva SpA");
    await u.type(within(dialogo).getByLabelText("RUT"), "123456785");
    await u.type(within(dialogo).getByLabelText("Nombre fantasía"), "Empresa Nueva");
    await u.click(within(dialogo).getByRole("button", { name: "Crear cliente" }));
    await waitFor(() => expect($("#nvCliente")).toHaveValue("Empresa Nueva"));
    expect(guardarClienteAction).toHaveBeenCalledWith(null, expect.objectContaining({ razonSocial: "Empresa Nueva SpA", nombreFantasia: "Empresa Nueva" }));
    // El cliente nuevo no tiene sucursales: la de antes se limpia, como al cambiar de cliente.
    expect($("#nvSuc")).toHaveValue("");
    expect($("#nvNecesita")).toHaveValue("Calibrar");
    expect(screen.getByRole("dialog", { name: "Nueva visita" })).toBeInTheDocument();
    expect(onCerrar).not.toHaveBeenCalled();
  }, 15_000);

  it("«Agregar sucursal nueva»: nace con el cliente elegido y queda elegida", async () => {
    vi.mocked(guardarSucursalAction).mockResolvedValue({ ok: true, id: 12 } as never);
    const u = abrir({}, { permisos: PERMISOS, marcas: MARCAS });
    await u.click($("#nvSuc"));
    await u.click(screen.getByRole("option", { name: "Agregar sucursal nueva" }));
    const dialogo = await screen.findByRole("dialog", { name: "Nueva sucursal" });
    await u.type(within(dialogo).getByLabelText("Nombre de la sucursal"), "Tienda Nueva");
    await u.type(within(dialogo).getByLabelText("Dirección"), "Av. Siempre Viva 123");
    await u.type(within(dialogo).getByLabelText("Comuna"), "Maipú");
    await u.click(within(dialogo).getByRole("button", { name: "Crear sucursal" }));
    await waitFor(() => expect($("#nvSuc")).toHaveValue("Tienda Nueva"));
    expect(guardarSucursalAction).toHaveBeenCalledWith(null, expect.objectContaining({ clienteId: 1, marcaId: 5, nombre: "Tienda Nueva" }));
    expect(screen.getByRole("dialog", { name: "Nueva visita" })).toBeInTheDocument();
  }, 15_000);

  it("con la sucursal recién creada aún sin llegar a las referencias, programar avisa en vez de fallar", async () => {
    vi.mocked(guardarSucursalAction).mockResolvedValue({ ok: true, id: 12 } as never);
    const u = abrir({}, { permisos: PERMISOS, marcas: MARCAS });
    await listo();
    await u.type($("#nvNecesita"), "Calibrar");
    await u.click($("#nvSuc"));
    await u.click(screen.getByRole("option", { name: "Agregar sucursal nueva" }));
    const dialogo = await screen.findByRole("dialog", { name: "Nueva sucursal" });
    await u.type(within(dialogo).getByLabelText("Nombre de la sucursal"), "Tienda Nueva");
    await u.type(within(dialogo).getByLabelText("Dirección"), "Av. Siempre Viva 123");
    await u.type(within(dialogo).getByLabelText("Comuna"), "Maipú");
    await u.click(within(dialogo).getByRole("button", { name: "Crear sucursal" }));
    await waitFor(() => expect($("#nvSuc")).toHaveValue("Tienda Nueva"));
    await u.click(screen.getByRole("button", { name: "Programar visita" }));
    expect(acciones.crearVisitaAction).not.toHaveBeenCalled();
    expect(onAviso).toHaveBeenCalledWith(expect.stringContaining("sucursal nueva"));
  }, 15_000);

  it("«Buscar por mall»: la lista de malls ofrece «Agregar mall nuevo» y el creado queda elegido", async () => {
    vi.mocked(guardarMallAction).mockResolvedValue({ ok: true, id: 8 } as never);
    const u = abrir({}, { permisos: PERMISOS });
    await u.click($("#nvByMall"));
    await u.click($("#nvCliente"));
    await u.click(screen.getByRole("option", { name: "Agregar mall nuevo" }));
    const dialogo = await screen.findByRole("dialog", { name: "Nuevo mall" });
    await u.type(within(dialogo).getByLabelText("Nombre del mall"), "Mall Nuevo");
    await u.type(within(dialogo).getByLabelText("Dirección"), "Calle 1");
    await u.type(within(dialogo).getByLabelText("Comuna"), "Providencia");
    await u.click(within(dialogo).getByRole("button", { name: "Crear mall" }));
    await waitFor(() => expect($("#nvCliente")).toHaveValue("Mall Nuevo"));
    expect($("#nvClienteLbl").textContent).toBe("Mall");
    expect($("#nvSuc")).toHaveValue("");
  }, 15_000);

  it("buscando por mall, la sucursal nueva hereda el cliente de la sucursal elegida", async () => {
    vi.mocked(guardarSucursalAction).mockResolvedValue({ ok: true, id: 13 } as never);
    const u = abrir({}, { permisos: PERMISOS, marcas: MARCAS });
    await u.click($("#nvByMall"));
    await u.click($("#nvSuc"));
    await u.click(screen.getByRole("option", { name: "Agregar sucursal nueva" }));
    const dialogo = await screen.findByRole("dialog", { name: "Nueva sucursal" });
    expect(within(dialogo).getByLabelText("Cliente")).toHaveValue("Cliente Uno");
  });
});
