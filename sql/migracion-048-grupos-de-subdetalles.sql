/* =====================================================================
   DMC Contingencia · migración 048 — varios grupos de subdetalles por tipo de problema
   Microsoft SQL Server 2022 · esquema $(ESQUEMA)

   El Checklist del panel (panel-operacion.html › «Tipos de problema») deja que
   un tipo de problema tenga más de un grupo de subdetalles, cada uno con su
   título y sus opciones, igual que los trabajos desde la migración 031.

     $(ESQUEMA).catalogo_problema_opcion.grupo
         NULL = el primer grupo, el que se titula con catalogo_problema.grupo_label,
         como hasta ahora. Con texto = un grupo adicional con ese nombre.

   Solo agrega una columna que admite NULL: no cambia ninguna fila ni ningún
   valor existente. La etiqueta sigue siendo única por tipo
   (uq_catalogo_problema_opcion): el problema guarda la opción marcada por su
   etiqueta.

   Aplícala ANTES de desplegar la app nueva: la app exige la versión 48.

   Requisito: tener aplicada la migración 047.
   Es idempotente: se puede correr varias veces sin romper nada.

   Uso:  node scripts/migrar.mjs --aplicar
         (o sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-048-grupos-de-subdetalles.sql)
   Para revertir: sql/migracion-048-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 47)
    THROW 50048, 'Falta aplicar la migración 047 antes que esta.', 1;
GO

BEGIN TRANSACTION;

IF COL_LENGTH('$(ESQUEMA).catalogo_problema_opcion', 'grupo') IS NULL
    ALTER TABLE $(ESQUEMA).catalogo_problema_opcion ADD grupo nvarchar(60) NULL;

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 48)
    INSERT INTO $(ESQUEMA).schema_version (version, descripcion)
    VALUES (48, N'Varios grupos de subdetalles por tipo de problema');

COMMIT;
GO

PRINT 'Migración 048 aplicada.';
GO
