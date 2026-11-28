/* =====================================================================
   DMC Contingencia · revierte la migración 049
   Borra $(ESQUEMA).notificacion_leida, la columna notificacion_usuario.sonido y
   la versión 49. Antes, revierte la 050 y vuelve a desplegar la app anterior
   (la que pide la versión 48). Los avisos leídos sueltos vuelven a contar como
   no leídos.

   Uso:  sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-049-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;
IF OBJECT_ID('$(ESQUEMA).notificacion_leida', 'U') IS NOT NULL
    DROP TABLE $(ESQUEMA).notificacion_leida;
IF OBJECT_ID('$(ESQUEMA).df_notif_usuario_sonido', 'D') IS NOT NULL
    ALTER TABLE $(ESQUEMA).notificacion_usuario DROP CONSTRAINT df_notif_usuario_sonido;
IF COL_LENGTH('$(ESQUEMA).notificacion_usuario', 'sonido') IS NOT NULL
    ALTER TABLE $(ESQUEMA).notificacion_usuario DROP COLUMN sonido;
DELETE FROM $(ESQUEMA).schema_version WHERE version = 49;
COMMIT;
GO
