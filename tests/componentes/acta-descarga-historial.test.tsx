import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { unzipSync } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Las acciones del servidor no se ejecutan: cualquier export es un espía.
const { accionFalsa } = vi.hoisted(() => ({
  accionFalsa: () => new Proxy({}, { get: (_o, k) => (k === "then" ? undefined : vi.fn()) }),
}));
vi.mock("@/app/actions/admin", accionFalsa);
vi.mock("@/app/actions/ediciones", accionFalsa);
vi.mock("@/app/actions/maestros", accionFalsa);
vi.mock("@/app/actions/personas-local", accionFalsa);
vi.mock("@/app/actions/adjuntos", accionFalsa);
vi.mock("@/app/actions/problemas-visita", accionFalsa);
vi.mock("@/app/actions/sucursales", accionFalsa);
vi.mock("@/app/actions/clientes", accionFalsa);
vi.mock("@/app/actions/contactos", accionFalsa);

import ActaView from "@/components/admin/ActaView";
import { ANCLA_HISTORIAL, useIrAlAncla } from "@/lib/ui/historial";
import { acotarFiltros, leerFiltrosVisitas } from "@/lib/ui/filtros-visitas";
import { mediosDelActa } from "@/lib/ui/medios-acta";
import { NOMBRE_CONSTANCIA } from "@/lib/ui/zip-actas";
import { pintar, visitaFalsa } from "../helpers/componentes";

const foto = (id: number, interno = false) => ({
  id,
  archivoUrl: `/api/visita/foto/${id}`,
  etiqueta: "Antena",
  interno,
  tomadaEn: "2026-10-26T10:00:00",
});

const acta = (extra: Record<string, unknown> = {}) =>
  visitaFalsa({
    folio: "V-0500",
    estado: "COMPLETADA",
    clienteId: 3,
    sucursalId: 8,
    cliente: { id: 3, nombreFantasia: "Cliente Uno", razonSocial: "Comercial Uno SpA" },
    sucursal: { id: 8, nombre: "Tienda Centro" },
    creadoEn: "2026-10-20T09:00:00",
    fotos: [],
    videos: [],
    adjuntos: [],
    firmas: [],
    problemas: [],
    trabajos: [],
    internos: [],
    ejecucion: undefined,
    ...extra,
  });

const conMedios = () =>
  acta({
    fotos: [foto(1), foto(2, true)],
    videos: [{ id: 4, archivoUrl: "/api/visita/video/4", mime: "video/mp4", bytes: 2, interno: true }],
    adjuntos: [{ id: 6, tipo: "FOTO", nombre: "plano.jpg", mime: "image/jpeg", bytes: 2, url: "/api/visita/adjunto/6" }],
  });

const pintarActa = (visita = acta(), permisos = ["visitas.ver", "clientes.ver", "sucursales.ver"]) =>
  pintar(<ActaView visita={visita} enviada={null} />, { permisos });

// «Descargar todo» vive dentro del menú «Descargar»; mientras trabaja dice «Descargando…».
type Usuario = Pick<ReturnType<typeof userEvent.setup>, "click">;
const itemTodo = () => screen.getByRole("menuitem", { name: /^(Descargar todo|Descargando)/ });
/** Abre el menú si está cerrado y devuelve la opción «Descargar todo». */
async function verTodo(u: Usuario = userEvent) {
  if (!screen.queryByRole("menu")) await u.click(screen.getByRole("button", { name: "Descargar" }));
  return itemTodo();
}
const elegirTodo = async (u: Usuario = userEvent) => u.click(await verTodo(u));

/** Las rutas que usa la descarga; la lista de medios sale de mediosDelActa, como en el servidor. */
function servidor(visita: ReturnType<typeof acta>, fallan: string[] = []) {
  return vi.fn(async (url: string) => {
    if (fallan.includes(url)) return new Response("", { status: 500 });
    if (url.startsWith("/api/visita/medios/")) return Response.json({ medios: mediosDelActa(visita) });
    return new Response(url.startsWith("/api/visita/acta/") ? "%PDF" : "xx");
  });
}

/** Lo que el navegador habría guardado: nombre y contenido. */
let guardados: { nombre: string; blob: Blob }[] = [];

beforeEach(() => {
  guardados = [];
  let ultimo: Blob;
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
    ultimo = b as Blob;
    return "blob:prueba";
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    guardados.push({ nombre: this.download, blob: ultimo });
  });
});

/** jsdom no trae Blob.arrayBuffer. */
const leer = (blob: Blob) =>
  new Promise<Uint8Array>((ok) => {
    const lector = new FileReader();
    lector.onload = () => ok(new Uint8Array(lector.result as ArrayBuffer));
    lector.readAsArrayBuffer(blob);
  });

describe("acta: «Descargar todo»", () => {
  it("solo se ofrece con el acta cerrada y sin eliminar", () => {
    const { unmount } = pintarActa(acta({ estado: "PROGRAMADA" }));
    expect(screen.queryByText(/Descargar todo/)).not.toBeInTheDocument();
    unmount();
    pintarActa(acta({ eliminacion: { en: "2026-10-27T10:00:00", por: "admin@ficticio.test" } }));
    expect(screen.queryByText(/Descargar todo/)).not.toBeInTheDocument();
  });

  it("entrega un .zip con el PDF, las fotos y los adjuntos, sin nada interno", async () => {
    const v = conMedios();
    const peticion = servidor(v);
    vi.stubGlobal("fetch", peticion);
    pintarActa(v);
    await elegirTodo();

    await waitFor(() => expect(guardados).toHaveLength(1));
    expect(guardados[0].nombre).toBe("Multimedia Comercial Uno SpA Tienda Centro.zip");
    expect(Object.keys(unzipSync(await leer(guardados[0].blob))).sort()).toEqual([
      "Tienda Centro/Comercial Uno SpA - Tienda Centro.pdf",
      "Tienda Centro/Multimedia Comercial Uno SpA Tienda Centro/Foto 1.jpg",
      "Tienda Centro/Multimedia Comercial Uno SpA Tienda Centro/Trabajo - plano.jpg",
    ]);
    const pedidas = peticion.mock.calls.map(([u]) => u);
    expect(pedidas).not.toContain("/api/visita/foto/2");
    expect(pedidas).not.toContain("/api/visita/video/4");
    expect(await screen.findByRole("status")).toHaveTextContent("1 acta descargada.");
  });

  it("sin nada adjunto baja el PDF suelto", async () => {
    const v = acta();
    vi.stubGlobal("fetch", servidor(v));
    pintarActa(v);
    await elegirTodo();
    await waitFor(() => expect(guardados.map((g) => g.nombre)).toEqual(["Comercial Uno SpA - Tienda Centro.pdf"]));
  });

  it("avisa lo que no se pudo incluir", async () => {
    const v = conMedios();
    vi.stubGlobal("fetch", servidor(v, ["/api/visita/foto/1"]));
    pintarActa(v);
    await elegirTodo();
    expect(await screen.findByRole("status")).toHaveTextContent(`1 acta descargada (1 archivo sin incluir, ver ${NOMBRE_CONSTANCIA}).`);
  });

  it("mientras trabaja queda tomado y bloquea las otras descargas; el segundo clic no pide nada", async () => {
    const v = conMedios();
    let soltar: (r: Response) => void = () => undefined;
    const peticion = vi.fn(() => new Promise<Response>((ok) => (soltar = ok)));
    vi.stubGlobal("fetch", peticion);
    pintarActa(v);
    const u = userEvent.setup();
    await elegirTodo(u);
    expect(await verTodo(u)).toBeDisabled();
    expect(await verTodo(u)).toHaveTextContent("Descargando");
    expect(peticion).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("menuitem", { name: /Fotos y videos/ })).toBeDisabled();
    await act(async () => soltar(new Response("", { status: 500 })));
    await waitFor(async () => expect(await verTodo(u)).toBeEnabled());
  });

  it("sin red avisa, no descarga nada y el botón vuelve a quedar disponible", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    pintarActa();
    await elegirTodo();
    expect(await screen.findByRole("status")).toHaveTextContent("No se pudo descargar el acta.");
    expect(await verTodo()).toBeEnabled();
    expect(guardados).toHaveLength(0);
  });
});

describe("acta: historial del cliente y del local", () => {
  const destino = (nombre: string) => screen.getByRole("link", { name: nombre }).getAttribute("href")!;

  it("con permiso lleva a la sección de historial de cada ficha", () => {
    pintarActa();
    expect(destino("Ver historial del cliente")).toBe("/admin/clientes/3#historial");
    expect(destino("Ver historial del local")).toBe("/admin/sucursales/8#historial");
  });

  it("sin permiso de las fichas lleva a Visitas filtrado, y el filtro sobrevive a la cascada", () => {
    pintarActa(acta(), ["visitas.ver"]);
    expect(destino("Ver historial del cliente")).toBe("/admin/visitas?cliente=3");
    const url = destino("Ver historial del local");
    expect(url).toBe("/admin/visitas?cliente=3&tienda=8");

    const consulta = new URLSearchParams(url.split("?")[1]);
    const filtros = leerFiltrosVisitas(Object.fromEntries(consulta), { verEliminadas: false });
    const lugares = [
      { region: "Metropolitana", mallId: null, mall: null, clienteId: 3, cliente: "Cliente Uno", marcaId: 1, marca: "Uno", sucursalId: 8, sucursal: "Centro" },
    ];
    expect(acotarFiltros(lugares, filtros).filtros).toMatchObject({ clienteIds: ["3"], sucursalIds: ["8"], estados: [], desde: "", hasta: "" });
  });

  it("cada permiso decide su propio enlace, también en una visita sin cerrar", () => {
    pintarActa(acta({ estado: "PROGRAMADA" }), ["visitas.ver", "sucursales.ver"]);
    expect(destino("Ver historial del cliente")).toBe("/admin/visitas?cliente=3");
    expect(destino("Ver historial del local")).toBe("/admin/sucursales/8#historial");
  });
});

describe("llegada a la ficha con ancla", () => {
  function Ficha() {
    useIrAlAncla(ANCLA_HISTORIAL);
    return <section id={ANCLA_HISTORIAL}>Historial de visitas</section>;
  }
  const cuadro = () => act(() => new Promise<void>((ok) => requestAnimationFrame(() => ok())));

  it("baja hasta el historial solo si la dirección lo pide", async () => {
    const bajar = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
    const sin = pintar(<Ficha />);
    await cuadro();
    expect(bajar).not.toHaveBeenCalled();
    sin.unmount();

    window.location.hash = `#${ANCLA_HISTORIAL}`;
    pintar(<Ficha />);
    await cuadro();
    expect(bajar).toHaveBeenCalledTimes(1);
    expect((bajar.mock.contexts[0] as Element).id).toBe(ANCLA_HISTORIAL);
    window.location.hash = "";
  });
});
