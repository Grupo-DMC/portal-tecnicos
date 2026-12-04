import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Lectura del logo del cliente (tabla de sys_clientes, solo en DMC_Core). Lo que
// importa: sin tabla o sin permiso, «sin logo» sin errores ni consultas de más.
const consultaCon = vi.fn();
const logInfo = vi.fn();
const logWarn = vi.fn();

vi.mock("@/lib/data/sql", () => ({
  consultaCon: (...args: unknown[]) => consultaCon(...args),
  F_TS: (col: string) => `CONVERT(varchar(19), ${col}, 126)`,
  num: (v: unknown) => (typeof v === "number" ? v : Number(v)),
  paramIds: (nombre: string, ids: readonly number[]) => [nombre, "nvarchar", JSON.stringify(ids)],
  subIds: (nombre: string) => `(SELECT CAST(value AS bigint) FROM OPENJSON(@${nombre}))`,
  sql: { NVarChar: () => "nvarchar", BigInt: "bigint" },
}));
vi.mock("@/lib/log", () => ({ log: { info: (...a: unknown[]) => logInfo(...a), warn: (...a: unknown[]) => logWarn(...a), error: vi.fn() } }));

import { getLogoDeCliente, olvidarComprobacionDeLogos, versionDeLogo, versionesDeLogos } from "@/lib/data/cliente-logo";
import { ajeno } from "@/lib/db/esquema";

const sqlDe = (llamada: number) => String(consultaCon.mock.calls[llamada][0]);

beforeEach(() => {
  consultaCon.mockReset();
  logInfo.mockReset();
  logWarn.mockReset();
  olvidarComprobacionDeLogos();
});

afterEach(() => {
  delete process.env.DB_SCHEMA;
  delete process.env.DB_SCHEMA_CLIENTES;
});

describe("ajeno · nombre de la tabla de logos", () => {
  it("sigue a DB_SCHEMA_CLIENTES (clientes en DMC_Core) y, sin ella, a DB_SCHEMA", () => {
    expect(ajeno("cliente_logo")).toBe("dmc.cliente_logo");
    process.env.DB_SCHEMA = "tecnico";
    process.env.DB_SCHEMA_CLIENTES = "clientes";
    expect(ajeno("cliente_logo")).toBe("clientes.cliente_logo");
  });
});

describe("lectura del logo", () => {
  it("sin la tabla (DMC_Contingencia): sin logos, una sola comprobación y una sola línea de log", async () => {
    consultaCon.mockResolvedValueOnce([{ ok: 0 }]);
    expect(await versionesDeLogos()).toEqual({});
    expect(await versionDeLogo(4)).toBeNull();
    expect(await getLogoDeCliente(4)).toBeNull();
    expect(consultaCon).toHaveBeenCalledTimes(1);
    expect(sqlDe(0)).toMatch(/OBJECT_ID\(@tabla, 'U'\)/);
    expect(consultaCon.mock.calls[0][1]).toEqual([["tabla", "nvarchar", "dmc.cliente_logo"]]);
    expect(logInfo).toHaveBeenCalledTimes(1);
    expect(logWarn).not.toHaveBeenCalled();
  });

  it("con la tabla: lee de clientes.cliente_logo solo la marca de tiempo, por id", async () => {
    process.env.DB_SCHEMA = "tecnico";
    process.env.DB_SCHEMA_CLIENTES = "clientes";
    consultaCon.mockResolvedValueOnce([{ ok: 1 }]).mockResolvedValueOnce([
      { cliente_id: "4", en: "2026-11-24T10:00:00" },
      { cliente_id: 9, en: "2026-11-25T08:30:00" },
    ]);
    expect(await versionesDeLogos()).toEqual({ 4: "2026-11-24T10:00:00", 9: "2026-11-25T08:30:00" });
    expect(sqlDe(1)).toMatch(/FROM clientes\.cliente_logo/);
    expect(sqlDe(1)).not.toMatch(/contenido/);
  });

  it("si la tabla desaparece o se quita el permiso (208/229) entre medio: sin logo y sin warn", async () => {
    consultaCon.mockResolvedValueOnce([{ ok: 1 }]).mockRejectedValueOnce(Object.assign(new Error("Invalid object name"), { number: 208 }));
    expect(await getLogoDeCliente(4)).toBeNull();
    expect(logWarn).not.toHaveBeenCalled();
    // Queda marcada como no disponible: no se vuelve a consultar.
    expect(await versionesDeLogos()).toEqual({});
    expect(consultaCon).toHaveBeenCalledTimes(2);
  });

  it("un error de otro tipo tampoco rompe la página: se registra y no hay logo", async () => {
    consultaCon.mockResolvedValueOnce([{ ok: 1 }]).mockRejectedValueOnce(new Error("timeout"));
    expect(await versionesDeLogos([1, 2])).toEqual({});
    expect(logWarn).toHaveBeenCalledTimes(1);
  });

  it("si la comprobación misma falla (base caída): sin logo", async () => {
    consultaCon.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await getLogoDeCliente(1)).toBeNull();
    expect(logWarn).toHaveBeenCalledTimes(1);
  });

  it("devuelve los bytes y el mime del logo", async () => {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    consultaCon.mockResolvedValueOnce([{ ok: 1 }]).mockResolvedValueOnce([{ mime: "image/png", contenido: bytes }]);
    expect(await getLogoDeCliente(4)).toEqual({ mime: "image/png", bytes });
  });
});
