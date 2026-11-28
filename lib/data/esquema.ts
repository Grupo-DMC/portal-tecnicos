import { T } from "@/lib/db/esquema";

// Versión del esquema — tecnico.schema_version (migración 025).
//
// La app da por hecho que la base tiene aplicadas todas las migraciones hasta
// VERSION_ESQUEMA: no hay caminos alternativos para una base atrasada. Cada
// migración nueva registra su número en tecnico.schema_version y sube esta
// constante en el mismo commit.

/** La versión que este código necesita. */
// 46: el permiso problemas.gestionar (migración 046).
// 47: contacto.recibe_actas (migración 047).
export const VERSION_ESQUEMA = 50;

/** La versión aplicada en la base: la mayor registrada. Para una consulta. */
export const SQL_VERSION_ESQUEMA = `(SELECT MAX(version) FROM ${T.schema_version})`;
