/* =====================================================================
   DMC Contingencia · revierte la migración 048
   Quita $(ESQUEMA).catalogo_problema_opcion.grupo y borra la versión 48. Antes,
   vuelve a desplegar la app anterior (la que pide la versión 47). Los
   subdetalles de los grupos adicionales pasan al primer grupo de su tipo.

   Uso:  sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-048-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;
IF COL_LENGTH('$(ESQUEMA).catalogo_problema_opcion', 'grupo') IS NOT NULL
    ALTER TABLE $(ESQUEMA).catalogo_problema_opcion DROP COLUMN grupo;
DELETE FROM $(ESQUEMA).schema_version WHERE version = 48;
COMMIT;
GO
