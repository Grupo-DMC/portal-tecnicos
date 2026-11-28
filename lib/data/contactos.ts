import "server-only";
import { consultaCon, enTransaccion, num, numONull, paramIds, sql, subIds, type Parametro } from "@/lib/data/sql";
import type { CargoContacto, Contacto, UbicacionTienda } from "@/lib/ui/contactos";
import { motivoParaGuardar } from "@/lib/ui/estado-activo";
import {
  anotarCambioDeEstado,
  bajaDeFila,
  columnasDeBaja,
  estadoActual,
  type ActorEstado,
} from "@/lib/data/estado-activo";
import { T } from "@/lib/db/esquema";

// Contactos y sus cargos (migración 029): tecnico.contacto y tecnico.contacto_cargo.
//
// El alcance de un cargo apunta a la tabla que corresponda según su tipo
// (cliente, marca o sucursal por id; la región por texto). No hay FK, así que
// `guardarContacto` comprueba dentro de la transacción que exista.

interface FilaContacto {
  id: number;
  nombre: string;
  email: string | null;
  telefono: string | null;
  activo: boolean;
  motivo_inactivo: string | null;
  recibe_actas: boolean;
  baja_por: string | null;
  baja_en: string | null;
}

interface FilaCargo {
  id: number;
  contacto_id: number;
  cargo: string;
  alcance_tipo: CargoContacto["alcanceTipo"];
  alcance_id: number | null;
  alcance_texto: string | null;
}

/** Todos los contactos con sus cargos, o solo los de `ids`. */
export async function listarContactos(filtro: { ids?: number[] } = {}): Promise<Contacto[]> {
  const params: Parametro[] = filtro.ids ? [paramIds("ids", filtro.ids)] : [];
  const baja = columnasDeBaja("contacto", "ct");
  const [contactos, cargos] = await Promise.all([
    consultaCon<FilaContacto>(
      `SELECT id, nombre, email, telefono, activo, motivo_inactivo, recibe_actas, ${baja.columnas}
         FROM ${T.contacto} ct
         ${baja.apply}
        ${filtro.ids ? `WHERE id IN ${subIds("ids")}` : ""}
        ORDER BY nombre`,
      params
    ),
    consultaCon<FilaCargo>(
      `SELECT id, contacto_id, cargo, alcance_tipo, alcance_id, alcance_texto FROM ${T.contacto_cargo}
        ${filtro.ids ? `WHERE contacto_id IN ${subIds("ids")}` : ""}
        ORDER BY id`,
      params
    ),
  ]);
  const porContacto = new Map<number, CargoContacto[]>();
  for (const c of cargos) {
    const lista = porContacto.get(num(c.contacto_id)) ?? [];
    lista.push({
      id: num(c.id),
      cargo: c.cargo,
      alcanceTipo: c.alcance_tipo,
      alcanceId: numONull(c.alcance_id),
      alcanceTexto: c.alcance_texto,
    });
    porContacto.set(num(c.contacto_id), lista);
  }
  return contactos.map((c) => ({
    id: num(c.id),
    nombre: c.nombre,
    email: c.email,
    telefono: c.telefono,
    activo: Boolean(c.activo),
    motivoInactivo: c.motivo_inactivo,
    recibeActas: Boolean(c.recibe_actas),
    baja: bajaDeFila(c),
    cargos: porContacto.get(num(c.id)) ?? [],
  }));
}

export async function getContacto(id: number): Promise<Contacto | undefined> {
  const [contacto] = await listarContactos({ ids: [id] });
  return contacto;
}

/** Ids de los contactos con algún cargo cuyo alcance cumple `condicion` (sobre `cc`). */
async function idsDeContactos(condicion: string, params: Parametro[]): Promise<number[]> {
  const filas = await consultaCon<{ contacto_id: number }>(
    `SELECT DISTINCT cc.contacto_id FROM ${T.contacto_cargo} cc WHERE ${condicion}`,
    params
  );
  return filas.map((f) => num(f.contacto_id));
}

/**
 * Los contactos que pueden aplicar a una tienda: los que tienen algún cargo con
 * alcance en ella, su marca, su región o su cliente. Con todos sus cargos, para
 * poder editarlos; quién aplica por cuál lo decide `contactosDeTienda`.
 */
export async function contactosCandidatos(t: UbicacionTienda): Promise<Contacto[]> {
  const ids = await idsDeContactos(
    `(cc.alcance_tipo = 'SUCURSAL' AND cc.alcance_id = @sucursal)
      OR (cc.alcance_tipo = 'MARCA' AND cc.alcance_id = @marca)
      OR (cc.alcance_tipo = 'CLIENTE' AND cc.alcance_id = @cliente)
      OR (cc.alcance_tipo = 'REGION' AND cc.alcance_texto = @region COLLATE Latin1_General_CI_AI)`,
    [
      ["sucursal", sql.BigInt, t.id],
      ["marca", sql.BigInt, t.marcaId],
      ["cliente", sql.BigInt, t.clienteId],
      ["region", sql.NVarChar(80), t.region],
    ]
  );
  return ids.length ? listarContactos({ ids }) : [];
}

/**
 * Los contactos propios de una tienda (con algún cargo de alcance SUCURSAL en
 * ella), activos. Son los que se sugieren al llenar el acta. Usa
 * ix_contacto_cargo_sucursal (migración 041).
 */
export async function contactosPropiosDeSucursal(sucursalId: number): Promise<Contacto[]> {
  const ids = await idsDeContactos(
    `cc.alcance_tipo = 'SUCURSAL' AND cc.alcance_id = @sucursal
      AND EXISTS (SELECT 1 FROM ${T.contacto} ct WHERE ct.id = cc.contacto_id AND ct.activo = 1)`,
    [["sucursal", sql.BigInt, sucursalId]]
  );
  return ids.length ? listarContactos({ ids }) : [];
}

/**
 * Quita un cargo de un contacto: el contacto deja de figurar en esa ficha,
 * pero sigue existiendo (con sus otros cargos, o sin ninguno) en Contactos.
 * Devuelve false si el cargo no era de ese contacto o ya no estaba.
 */
export async function quitarCargoDeContacto(contactoId: number, cargoId: number): Promise<boolean> {
  return enTransaccion(async (ej) => {
    const borradas = await ej.ejecutar(`DELETE FROM ${T.contacto_cargo} WHERE id = @cargo AND contacto_id = @contacto`, [
      ["cargo", sql.BigInt, cargoId],
      ["contacto", sql.BigInt, contactoId],
    ]);
    if (borradas === 0) return false;
    // Toca el contacto para que su fecha de actualización diga que cambió.
    await ej.ejecutar(`UPDATE ${T.contacto} SET nombre = nombre WHERE id = @contacto`, [["contacto", sql.BigInt, contactoId]]);
    return true;
  });
}

/**
 * Los contactos del cliente: con algún cargo en el cliente o en una de sus
 * marcas. Los propios de cada tienda se ven en la ficha de la sucursal.
 */
export async function contactosDeCliente(clienteId: number): Promise<Contacto[]> {
  const ids = await idsDeContactos(
    `(cc.alcance_tipo = 'CLIENTE' AND cc.alcance_id = @cliente)
      OR (cc.alcance_tipo = 'MARCA' AND cc.alcance_id IN (SELECT id FROM ${T.marca} WHERE cliente_id = @cliente))`,
    [["cliente", sql.BigInt, clienteId]]
  );
  return ids.length ? listarContactos({ ids }) : [];
}

export interface DatosContacto {
  nombre: string;
  email: string | null;
  telefono: string | null;
  activo: boolean;
  /** Obligatorio cuando `activo` es false. */
  motivoInactivo?: string | null;
  /** Recibe las actas por correo (migración 047). Sin valor: al crear, no; al editar, se deja como estaba. */
  recibeActas?: boolean;
  cargos: Omit<CargoContacto, "id">[];
}

/** Un cargo apunta a un cliente, marca o sucursal que no existe. */
export class AlcanceInexistente extends Error {
  constructor(public readonly cual: string) {
    super(`Alcance inexistente: ${cual}`);
    this.name = "AlcanceInexistente";
  }
}

const TABLA_DE_ALCANCE = { CLIENTE: "cliente", MARCA: "marca", SUCURSAL: "sucursal" } as const;

/**
 * Crea o actualiza un contacto y deja exactamente esos cargos, todo en una
 * transacción. Devuelve su id. El cargo viaja como JSON, igual que las
 * sucursales de una carga masiva: la lista no tiene largo fijo.
 */
export async function guardarContacto(id: number | null, d: DatosContacto, actor: ActorEstado | null = null): Promise<number> {
  const motivo = motivoParaGuardar(d.activo, d.motivoInactivo);
  return enTransaccion(async (ej) => {
    // Cada alcance que apunta a una fila tiene que existir.
    for (const tipo of ["CLIENTE", "MARCA", "SUCURSAL"] as const) {
      const ids = [...new Set(d.cargos.filter((c) => c.alcanceTipo === tipo).map((c) => c.alcanceId))];
      if (ids.length === 0) continue;
      const [fila] = await ej.consulta<{ n: number }>(
        `SELECT COUNT(*) AS n FROM ${T[TABLA_DE_ALCANCE[tipo]]} WHERE id IN ${subIds("ids")}`,
        [paramIds("ids", ids as number[])]
      );
      if (num(fila.n) !== ids.length) throw new AlcanceInexistente(tipo.toLowerCase());
    }

    const params: Parametro[] = [
      ["nombre", sql.NVarChar(120), d.nombre],
      ["email", sql.NVarChar(160), d.email],
      ["telefono", sql.VarChar(30), d.telefono],
      ["activo", sql.Bit, d.activo],
      ["motivo", sql.NVarChar(400), motivo],
      ["actas", sql.Bit, d.recibeActas ?? null],
    ];
    const antes = id === null ? null : await estadoActual(ej, "contacto", id);
    let contactoId: number;
    if (id === null) {
      // Se recoge el id en una tabla de paso: OUTPUT sin INTO falla en tablas con triggers.
      const [fila] = await ej.consulta<{ id: number }>(
        `DECLARE @nuevo TABLE (id bigint);
         INSERT INTO ${T.contacto} (nombre, email, telefono, activo, motivo_inactivo, recibe_actas)
         OUTPUT INSERTED.id INTO @nuevo
         VALUES (@nombre, @email, @telefono, @activo, @motivo, ISNULL(@actas, 0));
         SELECT id FROM @nuevo;`,
        params
      );
      contactoId = num(fila.id);
    } else {
      contactoId = id;
      const tocadas = await ej.ejecutar(
        `UPDATE ${T.contacto}
            SET nombre = @nombre, email = @email, telefono = @telefono, activo = @activo, motivo_inactivo = @motivo,
                recibe_actas = ISNULL(@actas, recibe_actas)
          WHERE id = @id`,
        [...params, ["id", sql.BigInt, id]]
      );
      if (tocadas === 0) throw new AlcanceInexistente("contacto");
    }
    await anotarCambioDeEstado(ej, { entidad: "contacto", id: contactoId, antes, despues: d.activo, motivo, actor });

    await ej.ejecutar(`DELETE FROM ${T.contacto_cargo} WHERE contacto_id = @id`, [["id", sql.BigInt, contactoId]]);
    if (d.cargos.length) {
      await ej.ejecutar(
        `INSERT INTO ${T.contacto_cargo} (contacto_id, cargo, alcance_tipo, alcance_id, alcance_texto)
         SELECT @id, j.cargo, j.tipo, j.alcance_id, j.texto
           FROM OPENJSON(@cargos)
                WITH (cargo nvarchar(80) '$.cargo', tipo varchar(10) '$.tipo',
                      alcance_id bigint '$.alcanceId', texto nvarchar(80) '$.texto') j`,
        [
          ["id", sql.BigInt, contactoId],
          [
            "cargos",
            sql.NVarChar(sql.MAX),
            JSON.stringify(
              d.cargos.map((c) => ({ cargo: c.cargo.trim(), tipo: c.alcanceTipo, alcanceId: c.alcanceId, texto: c.alcanceTexto }))
            ),
          ],
        ]
      );
    }
    return contactoId;
  });
}
