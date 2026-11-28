/* =====================================================================
   DMC Contingencia · revierte la migración 046
   Quita problemas.gestionar de los roles y borra la versión 46. Antes, vuelve
   a desplegar la app anterior (la que pide la versión 44).

   Uso:  sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-046-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;
DELETE FROM $(ESQUEMA).rol_permiso WHERE permiso = 'problemas.gestionar';
DELETE FROM $(ESQUEMA).schema_version WHERE version = 46;
COMMIT;
GO
