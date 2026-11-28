/* =====================================================================
   DMC Contingencia · revierte la migración 047
   Quita $(ESQUEMA).contacto.recibe_actas y borra la versión 47. Antes, vuelve a
   desplegar la app anterior (la que pide la versión 46). Se pierde qué
   contactos estaban marcados para recibir las actas.

   Uso:  sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-047-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;
DECLARE @tabla nvarchar(400) = N'$(ESQUEMA).contacto';
SELECT @tabla = base_object_name FROM sys.synonyms WHERE object_id = OBJECT_ID(N'$(ESQUEMA).contacto');
IF COL_LENGTH(@tabla, 'recibe_actas') IS NOT NULL
    EXEC (N'ALTER TABLE ' + @tabla + N' DROP CONSTRAINT df_contacto_recibe_actas; ALTER TABLE ' + @tabla + N' DROP COLUMN recibe_actas;');
DELETE FROM $(ESQUEMA).schema_version WHERE version = 47;
COMMIT;
GO
