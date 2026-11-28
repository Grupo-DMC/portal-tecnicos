import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  FilaDeLoteInvalida,
  crearLoteDeSucursales,
  fichaDeSucursal,
  historialDeSucursal,
  indicadoresDeSucursales,
  opcionesDeFiltroSucursales,
  paginaDeSucursales,
} from "@/lib/data/sucursales-ficha";
import { FILTRO_SUCURSALES_INICIAL } from "@/lib/ui/sucursales";
import { consulta } from "@/lib/data/sql";
import { hayBd, insertarVisita, limpiarDatos, sembrarMundo, uno, type Mundo } from "./_ayuda";
import { T } from "@/lib/db/esquema";

// Lista, ficha, historial y alta masiva de sucursales contra una base real:
// los filtros de la demo (suMatch) traducidos a SQL y la carga en una transacción.
describe.skipIf(!hayBd)("BD · sucursales: lista, ficha y alta masiva", () => {
  let m: Mundo;
  const HOY = "2026-11-27";
  const base = { ...FILTRO_SUCURSALES_INICIAL, q: "", pagina: 1 };

  beforeEach(async () => {
    await limpiarDatos();
    m = await sembrarMundo();
    await consulta(`
      UPDATE ${T.cliente} SET plan_calibracion = 0, garantia_meses = 12 WHERE id = ${m.clienteId};
      UPDATE ${T.sucursal} SET remota = 1, fecha_instalacion = '2026-06-01', codigo = 'TC-1' WHERE id = ${m.sucursalId};
      INSERT INTO ${T.mall} (nombre, direccion, comuna, region) VALUES (N'Mall Uno', N'Av. Mall 1', N'Providencia', N'Metropolitana');
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, mall_id, nombre, direccion, comuna, region, plan_calibracion)
        SELECT ${m.clienteId}, ${m.marcaId}, id, N'Cliente Uno · Mall Uno', direccion, comuna, region, 1 FROM ${T.mall};
      INSERT INTO ${T.sucursal} (cliente_id, marca_id, nombre, direccion, comuna, region, activo, motivo_inactivo)
        VALUES (${m.clienteId}, ${m.marcaId}, N'Cerrada', N'Calle 9', N'Temuco', N'Araucanía', 0, N'Cerró');
    `);
  });
  afterAll(() => limpiarDatos());

  it("los indicadores cuentan activas, plan, garantía vigente y remotas", async () => {
    expect(await indicadoresDeSucursales(HOY)).toEqual({ activas: 2, inactivas: 1, plan: 1, garantia: 1, remotas: 1, clientes: 1, malls: 1 });
  });

  it("filtra como la demo: a la calle, mall, región corta o larga, garantía, plan, estado y búsqueda", async () => {
    const nombres = async (f: Partial<typeof base>) => (await paginaDeSucursales({ ...base, ...f }, HOY)).filas.map((x) => x.nombre);
    expect(await nombres({})).toEqual(["Cliente Uno · Mall Uno", "Tienda Centro"]);
    expect(await nombres({ mall: "calle" })).toEqual(["Tienda Centro"]);
    const mall = await uno<{ id: number }>(`SELECT id FROM ${T.mall}`);
    expect(await nombres({ mall: String(mall!.id) })).toEqual(["Cliente Uno · Mall Uno"]);
    expect(await nombres({ gar: "si" })).toEqual(["Tienda Centro"]);
    expect(await nombres({ gar: "no" })).toEqual(["Cliente Uno · Mall Uno"]);
    expect(await nombres({ plan: "si" })).toEqual(["Cliente Uno · Mall Uno"]);
    expect(await nombres({ rem: "si" })).toEqual(["Tienda Centro"]);
    expect(await nombres({ est: "inactiva", region: "La Araucanía" })).toEqual(["Cerrada"]);
    expect(await nombres({ est: "", comuna: "temuco" })).toEqual(["Cerrada"]);
    expect(await nombres({ q: "tc-1" })).toEqual(["Tienda Centro"]);
    expect(await nombres({ q: "providencia" })).toEqual(["Cliente Uno · Mall Uno"]);
    expect(await nombres({ q: "CLIENTE uno", est: "" })).toHaveLength(3);
  });

  it("la fila trae plan y garantía hasta, y pagina de a 20", async () => {
    const p = await paginaDeSucursales(base, HOY);
    const t = p.filas.find((x) => x.nombre === "Tienda Centro")!;
    expect(t).toMatchObject({ plan: "no", garantiaHasta: "2027-06-01", remota: true, codigo: "TC-1", cliente: "Cliente Uno", mall: null });
    expect(p.filas.find((x) => x.mall)!.plan).toBe("propio");
    const lote = Array.from({ length: 25 }, (_, i) => `(${m.clienteId}, ${m.marcaId}, N'Extra ${String(i).padStart(2, "0")}', N'Calle', N'Santiago', N'Metropolitana')`);
    await consulta(`INSERT INTO ${T.sucursal} (cliente_id, marca_id, nombre, direccion, comuna, region) VALUES ${lote.join(",")}`);
    const p2 = await paginaDeSucursales({ ...base, pagina: 2 }, HOY);
    expect(p2.total).toBe(27);
    expect(p2.filas).toHaveLength(7);
    expect((await paginaDeSucursales({ ...base, pagina: 99 }, HOY)).pagina).toBe(2);
  });

  it("las opciones de los filtros salen de las sucursales", async () => {
    const o = await opcionesDeFiltroSucursales();
    expect(o.clientes).toEqual([{ id: m.clienteId, nombre: "Cliente Uno" }]);
    expect(o.malls.map((x) => x.nombre)).toEqual(["Mall Uno"]);
    expect(o.comunas).toEqual(["Providencia", "Santiago", "Temuco"]);
  });

  it("la ficha cuenta visitas, en espera, técnicos y años; el historial filtra por año y estado", async () => {
    await insertarVisita(m, { estado: "COMPLETADA", fecha: "2026-11-20" });
    await insertarVisita(m, { estado: "COMPLETADA", fecha: "2025-03-10" });
    await insertarVisita(m, { estado: "CANCELADA", fecha: "2026-10-01" });
    const prox = await insertarVisita(m, { estado: "PROGRAMADA", fecha: "2026-12-05" });
    const f = await fichaDeSucursal(m.sucursalId, HOY);
    expect(f).toMatchObject({ total: 4, completadas: 2, enEspera: 1, canceladas: 1, ultimos12: 3, anios: [2026, 2025] });
    expect(f.proxima).toEqual({ fecha: "2026-12-05", folio: prox.folio });
    expect(f.ultimaHecha?.fecha).toBe("2026-11-20");
    expect(f.tecnicos).toEqual([{ nombre: "Ana Pérez", n: 4 }]);
    expect(f.meses).toHaveLength(12);
    expect(f.meses[11]).toEqual({ mes: "2026-11", completadas: 1, otras: 0 });
    expect((await historialDeSucursal(m.sucursalId, { q: "", estado: "", anio: 2025, pagina: 1 })).total).toBe(1);
    expect((await historialDeSucursal(m.sucursalId, { q: "", estado: "CANCELADA", anio: 0, pagina: 1 })).total).toBe(1);
    expect((await historialDeSucursal(m.sucursalId, { q: "ana", estado: "", anio: 0, pagina: 1 })).total).toBe(4);
    const vacia = await fichaDeSucursal(
      Number((await uno<{ id: number }>(`SELECT id FROM ${T.sucursal} WHERE nombre = N'Cerrada'`))!.id),
      HOY
    );
    expect(vacia).toMatchObject({ total: 0, completadas: 0, proxima: null, ultimaHecha: null, tecnicos: [], anios: [] });
  });

  it("el alta masiva crea todas o ninguna y dice cuál falla", async () => {
    const fila = (nombre: string, codigo: string | null = null) => ({
      clienteId: m.clienteId,
      marcaId: m.marcaId,
      mallId: null,
      nombre,
      codigo,
      direccion: "Calle 1",
      comuna: "Santiago",
      region: "Metropolitana",
    });
    expect(await crearLoteDeSucursales([fila("Nueva A"), fila("Nueva B", "NB-1")])).toBe(2);
    const contar = async () => Number((await uno<{ n: number }>(`SELECT COUNT(*) AS n FROM ${T.sucursal}`))!.n);
    const antes = await contar();
    const err = await crearLoteDeSucursales([fila("Nueva C"), fila("tienda centro")]).catch((e) => e);
    expect(err).toBeInstanceOf(FilaDeLoteInvalida);
    expect(err.fila).toBe(1);
    const err2 = await crearLoteDeSucursales([fila("Nueva D", "nb-1")]).catch((e) => e);
    expect(err2.fila).toBe(0);
    expect(await contar()).toBe(antes);
  });
});
