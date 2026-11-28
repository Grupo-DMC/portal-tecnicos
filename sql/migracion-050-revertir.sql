/* =====================================================================
   DMC Contingencia · revierte la migración 050
   Borra $(ESQUEMA).usuario_sesion y la versión 50. Antes, apaga
   SESIONES_POR_EQUIPO y vuelve a desplegar la app anterior (la que pide la
   versión 49). Las sesiones abiertas siguen valiendo: su versión no cambia.

   Uso:  sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-050-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;
IF OBJECT_ID('$(ESQUEMA).usuario_sesion', 'U') IS NOT NULL
    DROP TABLE $(ESQUEMA).usuario_sesion;
DELETE FROM $(ESQUEMA).schema_version WHERE version = 50;
COMMIT;
GO
