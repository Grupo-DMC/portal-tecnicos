import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/data/cliente-logo");

import { GET } from "@/app/api/cliente/logo/[id]/route";
import { getLogoDeCliente } from "@/lib/data/cliente-logo";
import { entrarComo, salir } from "../helpers/sesion";

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (q = "") => new Request(`http://localhost/api/cliente/logo/5${q}`);
const logo = { mime: "image/webp", bytes: Buffer.from("RIFF0000WEBP") };

beforeEach(() => {
  vi.resetAllMocks();
  salir();
  vi.mocked(getLogoDeCliente).mockResolvedValue(logo);
});

describe("GET /api/cliente/logo/[id]", () => {
  it("sin sesión → 401 y no toca la base", async () => {
    expect((await GET(req(), params("5"))).status).toBe(401);
    expect(getLogoDeCliente).not.toHaveBeenCalled();
  });

  it("sin permiso para ver clientes → 403", async () => {
    entrarComo("coordinador", { permisos: ["visitas.ver"] });
    expect((await GET(req(), params("5"))).status).toBe(403);
    expect(getLogoDeCliente).not.toHaveBeenCalled();
  });

  it("el técnico (modo técnico) no lo pide → 403", async () => {
    entrarComo("tecnico");
    expect((await GET(req(), params("5"))).status).toBe(403);
  });

  it.each(["0", "-1", "abc", "1.5"])("id inválido «%s» → 404", async (id) => {
    entrarComo("admin");
    expect((await GET(req(), params(id))).status).toBe(404);
    expect(getLogoDeCliente).not.toHaveBeenCalled();
  });

  it("sin logo (o sin tabla de logos) → 404", async () => {
    entrarComo("admin");
    vi.mocked(getLogoDeCliente).mockResolvedValue(null);
    expect((await GET(req(), params("5"))).status).toBe(404);
  });

  it("entrega los bytes con su mime, como dato inerte y caché privada", async () => {
    entrarComo("coordinador", { permisos: ["clientes.ver"] });
    const r = await GET(req("?v=2026-11-24T10%3A00%3A00"), params("5"));
    expect(r.status).toBe(200);
    expect(getLogoDeCliente).toHaveBeenCalledWith(5);
    expect(r.headers.get("content-type")).toBe("image/webp");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
    expect(r.headers.get("cache-control")).toBe("private, max-age=86400");
    expect(Buffer.from(await r.arrayBuffer())).toEqual(logo.bytes);
    // Sin versión en la URL no se guarda sin revalidar.
    expect((await GET(req(), params("5"))).headers.get("cache-control")).toBe("private, no-cache");
  });
});
