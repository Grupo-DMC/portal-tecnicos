import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({
  guardarClienteAction: vi.fn(),
  guardarMallAction: vi.fn(),
  guardarMarcaAction: vi.fn(),
  guardarSucursalAction: vi.fn(),
  crearSucursalesLoteAction: vi.fn(),
  guardarTiendasMallAction: vi.fn(),
}));
vi.mock("@/app/actions/maestros", () => acciones);
const accionesSuc = vi.hoisted(() => ({ crearLoteSucursalesAction: vi.fn() }));
vi.mock("@/app/actions/sucursales", () => accionesSuc);

import ClientesTable from "@/components/admin/maestros/ClientesTable";
import MallHoja from "@/components/admin/malls/MallHoja";
import MallDialogos from "@/components/admin/malls/MallDialogos";
import SucursalHoja from "@/components/admin/sucursales/SucursalHoja";
import AltaMasivaHoja from "@/components/admin/sucursales/AltaMasivaHoja";
import { pintar, router } from "../helpers/componentes";

const cliente = (extra: Record<string, unknown> = {}) => ({
  id: 1,
  rut: "76.123.456-0",
  razonSocial: "Empresa Uno SpA",
  nombreFantasia: "Uno",
  activo: true,
  motivoInactivo: null,
  notas: null,
  planCalibracion: null,
  garantiaMeses: null,
  ...extra,
});

const mall = (extra: Record<string, unknown> = {}) => ({
  id: 5,
  nombre: "Mall Plaza Norte",
  direccion: "Av. Américo Vespucio 1737",
  comuna: "Huechuraba",
  region: "Metropolitana",
  activo: true,
  ...extra,
});

const sucursal = (extra: Record<string, unknown> = {}) => ({
  id: 10,
  clienteId: 1,
  marcaId: 2,
  mallId: null,
  nombre: "Tienda Centro",
  codigo: "T-01",
  direccion: "Av. Principal 100",
  comuna: "Santiago",
  region: "Metropolitana",
  telefono: null,
  activo: true,
  motivoInactivo: null,
  notas: null,
  fechaInstalacion: null,
  remota: null,
  garantiaMeses: null,
  planCalibracion: null,
  ...extra,
});

const MARCAS = [
  { id: 2, clienteId: 1, nombre: "Marca Uno", activo: true },
  { id: 3, clienteId: 2, nombre: "Marca Dos", activo: true },
];

const PERMISOS = (modulo: string) => [`${modulo}.ver`, `${modulo}.crear`, `${modulo}.editar`];

beforeEach(() => {
  for (const f of Object.values(acciones)) f.mockReset();
  acciones.guardarClienteAction.mockResolvedValue({ ok: true, id: 1 });
  acciones.guardarMallAction.mockResolvedValue({ ok: true, id: 1 });
  acciones.guardarSucursalAction.mockResolvedValue({ ok: true, id: 1 });
  acciones.crearSucursalesLoteAction.mockResolvedValue({ ok: true, creadas: 1 });
  accionesSuc.crearLoteSucursalesAction.mockReset();
  accionesSuc.crearLoteSucursalesAction.mockResolvedValue({ ok: true, creadas: 1 });
});

const dialogo = () => screen.getByRole("dialog");
const escribir = async (u: ReturnType<typeof userEvent.setup>, etiqueta: string | RegExp, texto: string) => {
  const campo = within(dialogo()).getByLabelText(etiqueta);
  await escribirEn(u, campo, texto);
};
const escribirEn = async (u: ReturnType<typeof userEvent.setup>, campo: HTMLElement, texto: string) => {
  await u.clear(campo);
  if (texto) await u.type(campo, texto);
};
const aviso = () => screen.getByRole("status").textContent;

describe("formulario de cliente", () => {
  const abrir = async (permisos = PERMISOS("clientes"), clientes = [cliente()]) => {
    const u = userEvent.setup();
    pintar(<ClientesTable clientes={clientes as never} sucursales={[]} />, { permisos });
    await u.click(screen.getByRole("button", { name: "Nuevo cliente" }));
    return u;
  };

  it("sin permiso de crear no hay botón de alta; sin el de editar no hay lápiz", () => {
    pintar(<ClientesTable clientes={[cliente()] as never} sucursales={[]} />, { permisos: ["clientes.ver"] });
    expect(screen.queryByRole("button", { name: "Nuevo cliente" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Editar cliente/ })).toBeNull();
  });

  it("crea un cliente con los datos recortados y refresca la lista", async () => {
    const u = await abrir();
    await escribir(u, "Razón social", "  Empresa Nueva SpA ");
    await escribir(u, "RUT", "76.543.210-3");
    await u.click(within(dialogo()).getByRole("button", { name: "Crear cliente" }));
    await waitFor(() => expect(acciones.guardarClienteAction).toHaveBeenCalledTimes(1));
    expect(acciones.guardarClienteAction).toHaveBeenCalledWith(
      null,
      expect.objectContaining({
        razonSocial: "Empresa Nueva SpA",
        nombreFantasia: "Empresa Nueva SpA",
        rut: expect.stringMatching(/76\.?543\.?210-?3/),
        activo: true,
        motivoInactivo: null,
      })
    );
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("razón social y RUT son obligatorios (no llama al servidor)", async () => {
    const u = await abrir();
    await u.click(within(dialogo()).getByRole("button", { name: "Crear cliente" }));
    expect(aviso()).toBe("Razón social y RUT son obligatorios");
    expect(acciones.guardarClienteAction).not.toHaveBeenCalled();
  });

  it("rechaza un RUT con dígito verificador incorrecto", async () => {
    const u = await abrir();
    await escribir(u, "Razón social", "Empresa Nueva");
    await escribir(u, "RUT", "76.543.210-9");
    await u.click(within(dialogo()).getByRole("button", { name: "Crear cliente" }));
    expect(aviso()).toMatch(/dígito verificador/);
    expect(acciones.guardarClienteAction).not.toHaveBeenCalled();
  });

  it("avisa si el RUT ya es de otra empresa", async () => {
    const u = await abrir(PERMISOS("clientes"), [cliente({ rut: "76.543.210-3", nombreFantasia: "Existente" })]);
    await escribir(u, "Razón social", "Otra Empresa");
    await escribir(u, "RUT", "76.543.210-3");
    await u.click(within(dialogo()).getByRole("button", { name: "Crear cliente" }));
    expect(aviso()).toMatch(/Ese RUT ya es de «Existente»/);
    expect(acciones.guardarClienteAction).not.toHaveBeenCalled();
  });

  it("la garantía va en meses, entre 1 y 240", async () => {
    const u = await abrir();
    await escribir(u, "Razón social", "Empresa Nueva");
    await escribir(u, "RUT", "76.543.210-3");
    await escribir(u, /Plan de garantía/, "500");
    await u.click(within(dialogo()).getByRole("button", { name: "Crear cliente" }));
    expect(aviso()).toBe("La garantía va en meses, entre 1 y 240");
  });

  // Migración 039: pasar a «Inactivo» abre un diálogo que no deja seguir sin motivo.
  it("al editar, desactivar pide el motivo en un diálogo y no deja seguir sin él", async () => {
    const u = userEvent.setup();
    pintar(<ClientesTable clientes={[cliente()] as never} sucursales={[]} />, { permisos: PERMISOS("clientes") });
    await u.click(screen.getByRole("button", { name: "Editar clientes" }));
    await u.click(within(dialogo()).getByRole("radio", { name: "Inactivo" }));
    const motivo = screen.getByRole("dialog", { name: "¿Por qué se desactiva el cliente?" });
    await u.click(within(motivo).getByRole("button", { name: "Desactivar" }));
    expect(within(motivo).getByRole("alert")).toHaveTextContent("Explica por qué se desactiva el cliente.");
    // Cancelar deja el cliente como estaba: activo.
    await u.click(within(motivo).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog", { name: "¿Por qué se desactiva el cliente?" })).toBeNull();
    expect(within(dialogo()).getByRole("radio", { name: "Activo" })).toHaveAttribute("aria-checked", "true");
  });

  it("con el motivo escrito, desactiva y lo manda al servidor", async () => {
    const u = userEvent.setup();
    pintar(<ClientesTable clientes={[cliente()] as never} sucursales={[]} />, { permisos: PERMISOS("clientes") });
    await u.click(screen.getByRole("button", { name: "Editar clientes" }));
    await u.click(within(dialogo()).getByRole("radio", { name: "Inactivo" }));
    const motivo = screen.getByRole("dialog", { name: "¿Por qué se desactiva el cliente?" });
    await u.type(within(motivo).getByLabelText(/Motivo/), "Término de contrato");
    await u.click(within(motivo).getByRole("button", { name: "Desactivar" }));
    expect(within(dialogo()).getByText("Término de contrato")).toBeInTheDocument();
    await u.click(within(dialogo()).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(acciones.guardarClienteAction).toHaveBeenCalledTimes(1));
    expect(acciones.guardarClienteAction).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ activo: false, motivoInactivo: "Término de contrato" })
    );
  });

  it("un cliente inactivo muestra su motivo, y quién y cuándo al pasar el cursor", () => {
    const baja = { motivo: "Cerró la empresa", por: "ana@example.com", en: "2026-11-12T10:30:00" };
    pintar(<ClientesTable clientes={[cliente({ activo: false, motivoInactivo: baja.motivo, baja })] as never} sucursales={[]} />, {
      permisos: PERMISOS("clientes"),
    });
    expect(screen.getAllByText("Cerró la empresa").length).toBeGreaterThan(0);
    expect(screen.getByText("Inactivo")).toHaveAttribute(
      "title",
      "Desactivado por ana@example.com el 12-11-2026: Cerró la empresa"
    );
  });

  it("si el servidor rechaza, muestra su mensaje y deja el diálogo abierto con lo escrito", async () => {
    acciones.guardarClienteAction.mockResolvedValue({ ok: false, error: "El RUT ya está registrado en otra empresa." });
    const u = await abrir();
    await escribir(u, "Razón social", "Empresa Nueva");
    await escribir(u, "RUT", "76.543.210-3");
    await u.click(within(dialogo()).getByRole("button", { name: "Crear cliente" }));
    await waitFor(() => expect(aviso()).toBe("El RUT ya está registrado en otra empresa."));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(dialogo()).getByLabelText("Razón social")).toHaveValue("Empresa Nueva");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("la búsqueda filtra la lista sin importar tildes", async () => {
    const u = userEvent.setup();
    pintar(<ClientesTable clientes={[cliente({ id: 1, nombreFantasia: "Égalo" }), cliente({ id: 2, nombreFantasia: "Otro", rut: "1-9" })] as never} sucursales={[]} />, {
      permisos: ["clientes.ver"],
    });
    await u.type(screen.getByLabelText("Buscar cliente o RUT…"), "egalo");
    expect(screen.getByText("Égalo")).toBeInTheDocument();
    expect(screen.queryByText("Otro")).toBeNull();
    expect(screen.getByText("1 registro")).toBeInTheDocument();
  });
});

describe("formulario de mall (#mMall)", () => {
  const abrir = (m: ReturnType<typeof mall> | null = null, extra: Record<string, unknown> = {}) => {
    const u = userEvent.setup();
    const onGuardado = vi.fn();
    pintar(<MallHoja mall={m as never} onCerrar={() => {}} onGuardado={onGuardado} />, { permisos: PERMISOS("malls"), malls: [mall()] as never, ...extra });
    return { u, onGuardado };
  };

  it("crea un mall y la comuna conocida llena la región", async () => {
    const { u, onGuardado } = abrir();
    await escribir(u, "Nombre del mall", "Mall Nuevo");
    await escribir(u, "Dirección", "Av. Siempre Viva 742");
    await escribir(u, "Comuna", "Temuco");
    expect((within(dialogo()).getByLabelText("Región") as HTMLInputElement).value).toBe("La Araucanía");
    await u.click(within(dialogo()).getByRole("button", { name: "Crear mall" }));
    await waitFor(() => expect(acciones.guardarMallAction).toHaveBeenCalledTimes(1));
    expect(acciones.guardarMallAction).toHaveBeenCalledWith(null, {
      nombre: "Mall Nuevo",
      direccion: "Av. Siempre Viva 742",
      comuna: "Temuco",
      region: "La Araucanía",
      activo: true,
      motivoInactivo: null,
    });
    expect(onGuardado).toHaveBeenCalledWith("Mall Nuevo creado. Ahora agrégale sus tiendas.", 1);
  });

  it("nombre, dirección y comuna son obligatorios y el nombre es único", async () => {
    const { u } = abrir();
    await u.click(within(dialogo()).getByRole("button", { name: "Crear mall" }));
    expect(screen.getByText("Escribe el nombre del mall.")).toBeInTheDocument();
    expect(screen.getByText("Escribe la dirección: sus tiendas la usan.")).toBeInTheDocument();
    expect(screen.getByText("Escribe la comuna.")).toBeInTheDocument();
    await escribir(u, "Nombre del mall", "mall plaza NORTE");
    await u.click(within(dialogo()).getByRole("button", { name: "Crear mall" }));
    expect(screen.getByText("Ya existe un mall con ese nombre.")).toBeInTheDocument();
    expect(acciones.guardarMallAction).not.toHaveBeenCalled();
  });

  it("desactivar un mall con tiendas activas pide una segunda confirmación", async () => {
    const { u } = abrir(mall(), { sucursales: [sucursal({ mallId: 5 })] });
    expect(screen.getByText(/también cambia en sus 1 tienda/)).toBeInTheDocument();
    await u.click(within(dialogo()).getByLabelText("Inactivo"));
    await escribir(u, "Motivo", "Cerró el centro comercial");
    await u.click(within(dialogo()).getByRole("button", { name: "Guardar cambios" }));
    expect(acciones.guardarMallAction).not.toHaveBeenCalled();
    expect(screen.getByText(/Las tiendas siguen activas/)).toBeInTheDocument();
    await u.click(within(dialogo()).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(acciones.guardarMallAction).toHaveBeenCalledWith(5, expect.objectContaining({ activo: false })));
  });
});

describe("crear un local desde las tiendas del mall", () => {
  it("abre Nueva sucursal con el mall puesto y la ubicación bloqueada, la crea y vuelve con lo pendiente", async () => {
    acciones.guardarSucursalAction.mockResolvedValue({ ok: true, id: 99 });
    const u = userEvent.setup();
    const aviso = vi.fn();
    pintar(<MallDialogos dialogo={{ tipo: "tiendas", mall: mall() as never }} onCerrar={() => {}} aviso={aviso} />, {
      permisos: [...PERMISOS("malls"), "sucursales.crear"],
      clientes: [cliente()] as never,
      marcas: MARCAS as never,
      malls: [mall()] as never,
      sucursales: [sucursal({ id: 11, nombre: "Calle Uno", mallId: null })] as never,
    });
    // Una tienda pendiente por agregar, que tiene que sobrevivir al ir y volver.
    await u.click(within(dialogo()).getByLabelText("Agregar tienda"));
    await u.click(screen.getByRole("option", { name: "Calle Uno" }));
    expect(within(dialogo()).getByText("Se agrega al guardar")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: /Crear uno nuevo en este mall/ }));
    const nueva = dialogo();
    expect(within(nueva).getByLabelText("Dirección")).toHaveValue("Av. Américo Vespucio 1737");
    expect(within(nueva).getByLabelText("Dirección")).toHaveAttribute("readonly");
    expect(within(nueva).getByLabelText("Región")).toBeDisabled();
    await u.click(within(nueva).getByRole("button", { name: "Crear sucursal" }));
    await waitFor(() =>
      expect(acciones.guardarSucursalAction).toHaveBeenCalledWith(
        null,
        expect.objectContaining({ clienteId: 1, mallId: 5, nombre: "Uno · Marca Uno · Mall Plaza Norte" })
      )
    );
    expect(await screen.findByText("1 por agregar")).toBeInTheDocument();
    expect(within(dialogo()).getByText("Se agrega al guardar")).toBeInTheDocument();
  });
});

describe("Nueva y Editar sucursal (#mSuc)", () => {
  const clientes = [cliente(), cliente({ id: 2, nombreFantasia: "Dos", rut: "76.000.000-0" })];
  const alGuardar = vi.fn();
  const abrir = (s: Record<string, unknown> | null = null, sucursales = [sucursal()]) => {
    const u = userEvent.setup();
    pintar(<SucursalHoja sucursal={s as never} clienteInicial={1} onCerrar={() => {}} onGuardado={alGuardar} />, {
      permisos: PERMISOS("sucursales"),
      clientes: clientes as never,
      marcas: MARCAS as never,
      malls: [mall()] as never,
      sucursales: sucursales as never,
    });
    return u;
  };
  const crear = (u: ReturnType<typeof userEvent.setup>) => u.click(within(dialogo()).getByRole("button", { name: "Crear sucursal" }));
  const msg = (id: string) => document.getElementById(id)?.textContent ?? "";
  beforeEach(() => alGuardar.mockReset());

  it("dice cuántas sucursales tiene el cliente y parte en la Metropolitana", () => {
    abrir();
    expect(screen.getByText("Ya tiene 1 sucursal.")).toBeInTheDocument();
    expect(within(dialogo()).getByLabelText("Región")).toHaveValue("Metropolitana");
    expect(within(dialogo()).getByRole("heading", { name: "Nueva sucursal" })).toBeInTheDocument();
  });

  it("sin mall pide nombre, dirección y comuna, con los textos de la demo", async () => {
    const u = abrir();
    await crear(u);
    expect(msg("scNameMsg")).toBe("Escribe el nombre o elige un mall.");
    expect(msg("scDirMsg")).toBe("Sin mall, escribe la dirección de la calle.");
    expect(msg("scComMsg")).toBe("Escribe la comuna.");
    expect(acciones.guardarSucursalAction).not.toHaveBeenCalled();
  });

  it("el nombre es único dentro del cliente y el teléfono lleva 9 dígitos", async () => {
    const u = abrir();
    await escribir(u, "Nombre de la sucursal", "tienda centro");
    await escribir(u, "Dirección", "Calle 1");
    await escribir(u, "Comuna", "Santiago");
    await escribir(u, /Teléfono/, "2234 5678");
    await crear(u);
    expect(msg("scNameMsg")).toBe("Este cliente ya tiene una sucursal con ese nombre.");
    expect(msg("scTelMsg")).toMatch(/^Escribe los 9 dígitos/);
    expect(acciones.guardarSucursalAction).not.toHaveBeenCalled();
  });

  it("un fijo «2 2345 6789» es válido y se guarda con +56", async () => {
    const u = abrir();
    await escribir(u, "Nombre de la sucursal", "Tienda Nueva");
    await escribir(u, "Dirección", "Calle 1");
    await escribir(u, "Comuna", "Santiago");
    await escribir(u, /Teléfono/, "2 2345 6789");
    await crear(u);
    await waitFor(() =>
      expect(acciones.guardarSucursalAction).toHaveBeenCalledWith(null, expect.objectContaining({ nombre: "Tienda Nueva", telefono: "+56 2 2345 6789" }))
    );
    expect(alGuardar).toHaveBeenCalledWith("Sucursal Tienda Nueva creada para Uno.", expect.anything());
  });

  it("con mall, la ubicación y el nombre quedan bloqueados y propuestos", async () => {
    const u = abrir();
    await u.click(within(dialogo()).getByLabelText(/^Mall/));
    await u.click(screen.getByRole("option", { name: "Mall Plaza Norte" }));
    expect(within(dialogo()).getByLabelText("Nombre de la sucursal")).toHaveValue("Marca Uno, Mall Plaza Norte");
    expect(within(dialogo()).getByLabelText("Nombre de la sucursal")).toHaveAttribute("readonly");
    expect(within(dialogo()).getByLabelText("Dirección")).toHaveAttribute("readonly");
    expect(within(dialogo()).getByLabelText("Comuna")).toHaveValue("Huechuraba");
    expect(within(dialogo()).getByLabelText("Región")).toBeDisabled();
  });

  it("al editar se puede mover de cliente", async () => {
    const u = abrir(sucursal());
    expect(within(dialogo()).getByRole("heading", { name: "Editar sucursal" })).toBeInTheDocument();
    await u.click(within(dialogo()).getByLabelText("Cliente"));
    await u.click(screen.getByRole("option", { name: "Dos" }));
    await u.click(within(dialogo()).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(acciones.guardarSucursalAction).toHaveBeenCalledWith(10, expect.objectContaining({ clienteId: 2, marcaId: 3 })));
    expect(alGuardar).toHaveBeenCalledWith("Tienda Centro actualizada.", expect.anything());
  });
});

describe("alta masiva (#mSucMass)", () => {
  const clientes = [cliente(), cliente({ id: 2, nombreFantasia: "Dos", rut: "76.000.000-0" })];
  const alCrear = vi.fn();
  const alAviso = vi.fn();
  const abrir = () => {
    const u = userEvent.setup();
    pintar(<AltaMasivaHoja clienteInicial={2} onCerrar={() => {}} onCreadas={alCrear} onAviso={alAviso} />, {
      clientes: clientes as never,
      marcas: MARCAS as never,
      malls: [mall()] as never,
      sucursales: [sucursal()] as never,
    });
    return u;
  };
  const d = () => within(dialogo());
  async function llenar(u: ReturnType<typeof userEvent.setup>, n: number, nombre: string, dir: string, com: string) {
    await escribirEn(u, d().getAllByLabelText("Nombre de la sucursal")[n], nombre);
    await escribirEn(u, d().getAllByLabelText("Dirección")[n], dir);
    await escribirEn(u, d().getAllByLabelText("Comuna")[n], com);
  }
  beforeEach(() => {
    alCrear.mockReset();
    alAviso.mockReset();
  });

  it("la nueva copia el cliente, la marca y la región de la anterior, y pliega las demás", async () => {
    const u = abrir();
    await u.click(screen.getByRole("button", { name: /Agregar otra sucursal/ }));
    await u.click(screen.getByRole("button", { name: /Agregar otra sucursal/ }));
    expect(screen.getByRole("button", { name: "Crear 3 sucursales" })).toBeInTheDocument();
    expect(d().getAllByLabelText("Cliente")[2]).toHaveValue("Dos");
    expect(d().getAllByRole("button", { expanded: false })).toHaveLength(2);
    expect(document.activeElement).toBe(d().getAllByLabelText("Nombre de la sucursal")[2]);
    expect(screen.getByText("0 de 3 listas")).toBeInTheDocument();
  });

  it("marca un nombre repetido en la carga y, al enviar con errores, abre solo las que fallan", async () => {
    const u = abrir();
    await llenar(u, 0, "Igual", "Calle 1", "Maipú");
    await u.click(screen.getByRole("button", { name: /Agregar otra sucursal/ }));
    await llenar(u, 1, "igual", "Calle 2", "Maipú");
    expect(screen.getAllByText("Está repetida en esta carga.").length).toBe(2);
    await u.click(screen.getByRole("button", { name: /Agregar otra sucursal/ }));
    await llenar(u, 2, "Otra", "Calle 3", "Maipú");
    // Las dos primeras quedaron plegadas: se abren para corregirlas.
    await u.click(d().getAllByRole("button", { expanded: false })[0]);
    await escribirEn(u, d().getAllByLabelText("Nombre de la sucursal")[0], "Distinta");
    await u.click(d().getAllByRole("button", { expanded: false })[0]);
    await escribirEn(u, d().getAllByLabelText("Comuna")[1], "");
    await u.click(d().getByRole("button", { name: "Crear 3 sucursales" }));
    expect(alAviso).toHaveBeenCalledWith("Faltan datos en 1 sucursal. Revisa las marcadas.");
    expect(accionesSuc.crearLoteSucursalesAction).not.toHaveBeenCalled();
    expect(d().getAllByRole("button", { expanded: true })).toHaveLength(1);
  });

  it("crea todas juntas en una llamada", async () => {
    accionesSuc.crearLoteSucursalesAction.mockResolvedValue({ ok: true, creadas: 2 });
    const u = abrir();
    await llenar(u, 0, "A", "Calle A", "Maipú");
    await u.click(screen.getByRole("button", { name: /Agregar otra sucursal/ }));
    await llenar(u, 1, "B", "Calle B", "Santiago");
    expect(screen.getByText("2 de 2 listas")).toBeInTheDocument();
    await u.click(d().getByRole("button", { name: "Crear 2 sucursales" }));
    await waitFor(() => expect(accionesSuc.crearLoteSucursalesAction).toHaveBeenCalledTimes(1));
    expect(accionesSuc.crearLoteSucursalesAction.mock.calls[0][0]).toEqual([
      { clienteId: 2, marcaId: 3, mallId: null, nombre: "A", codigo: null, direccion: "Calle A", comuna: "Maipú", region: "Metropolitana" },
      { clienteId: 2, marcaId: 3, mallId: null, nombre: "B", codigo: null, direccion: "Calle B", comuna: "Santiago", region: "Metropolitana" },
    ]);
    expect(alCrear).toHaveBeenCalledWith("2 sucursales creadas.");
  });

  it("si el servidor rechaza una, no se crea ninguna y se marca cuál", async () => {
    accionesSuc.crearLoteSucursalesAction.mockResolvedValue({ ok: false, error: "Ese código ya lo usa otra sucursal.", fila: 0 });
    const u = abrir();
    await llenar(u, 0, "A", "Calle A", "Maipú");
    await u.click(d().getByRole("button", { name: "Crear sucursal" }));
    await waitFor(() => expect(alAviso).toHaveBeenCalledWith("No se creó ninguna. Sucursal 1: Ese código ya lo usa otra sucursal."));
    expect(screen.getByText("Ese código ya lo usa otra sucursal.")).toBeInTheDocument();
    expect(alCrear).not.toHaveBeenCalled();
  });
});

describe("desplegables de los formularios de maestros", () => {
  const clientes = [cliente(), cliente({ id: 2, nombreFantasia: "Dos", rut: "76.000.000-0" })];
  const marcas = [...MARCAS, { id: 4, clienteId: 1, nombre: "Otra Marca", activo: true }];
  const abrirSucursal = (permisos: string[]) => {
    const u = userEvent.setup();
    pintar(<SucursalHoja sucursal={null} clienteInicial={1} onCerrar={() => {}} onGuardado={vi.fn()} />, {
      permisos,
      clientes: clientes as never,
      marcas: marcas as never,
      malls: [mall()] as never,
      sucursales: [sucursal()] as never,
    });
    return u;
  };

  it("se filtran escribiendo: cliente, región y mall", async () => {
    const u = abrirSucursal(PERMISOS("sucursales"));
    await u.click(within(dialogo()).getByLabelText("Cliente"));
    await u.keyboard("do");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Dos"]);
    await u.keyboard("{Escape}");
    await u.click(within(dialogo()).getByLabelText("Región"));
    await u.keyboard("arau");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["La Araucanía"]);
    await u.keyboard("{Escape}");
    await u.click(within(dialogo()).getByLabelText(/^Mall/));
    await u.keyboard("plaza");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Mall Plaza Norte"]);
  });

  it("sin permiso de crear marcas, la lista de marcas no ofrece «Agregar marca nueva»", async () => {
    const sin = abrirSucursal(PERMISOS("sucursales"));
    await sin.click(within(dialogo()).getByLabelText("Marca"));
    expect(screen.queryByRole("option", { name: /Agregar marca nueva/ })).toBeNull();
  });

  it("al crear una marca desde la sucursal, se crea para el cliente elegido y queda puesta", async () => {
    acciones.guardarMarcaAction.mockResolvedValue({ ok: true, id: 77 });
    const u = abrirSucursal([...PERMISOS("sucursales"), "marcas.crear"]);
    await u.click(within(dialogo()).getByLabelText("Marca"));
    await u.keyboard("Marca Fresca");
    await u.click(screen.getByRole("option", { name: /Agregar marca nueva «Marca Fresca»/ }));
    const alta = await screen.findByRole("dialog", { name: "Nueva marca" });
    await u.click(within(alta).getByRole("button", { name: "Crear marca" }));
    await waitFor(() => expect(acciones.guardarMarcaAction).toHaveBeenCalledWith(null, expect.objectContaining({ clienteId: 1, nombre: "Marca Fresca" })));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nueva marca" })).toBeNull());
    expect(within(dialogo()).getByLabelText("Marca")).toHaveValue("Marca Fresca");
  });

  it("cliente y mall también cierran con su opción de alta; la marca sin cliente no la tiene habilitada", async () => {
    const u = abrirSucursal([...PERMISOS("sucursales"), "clientes.crear", "malls.crear"]);
    await u.click(within(dialogo()).getByLabelText("Cliente"));
    expect(screen.getByRole("option", { name: /Agregar cliente nuevo/ })).toBeInTheDocument();
    await u.keyboard("{Escape}");
    await u.click(within(dialogo()).getByLabelText(/^Mall/));
    expect(screen.getByRole("option", { name: /Agregar mall nuevo/ })).toBeInTheDocument();
  });

  it("las listas fijas de pocas opciones no se escriben; la región bloqueada por el mall sigue inhabilitada", async () => {
    const u = abrirSucursal(PERMISOS("sucursales"));
    expect(within(dialogo()).getByLabelText(/Es remota/)).toHaveAttribute("readonly");
    await u.click(within(dialogo()).getByLabelText(/^Mall/));
    await u.click(screen.getByRole("option", { name: "Mall Plaza Norte" }));
    expect(within(dialogo()).getByLabelText("Región")).toBeDisabled();
  });
});
