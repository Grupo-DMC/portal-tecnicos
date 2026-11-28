/* =====================================================================
   DMC Contingencia · migración 049 — campanita: leídas una a una y sonido
   Microsoft SQL Server 2022 · esquema $(ESQUEMA)

   La campanita del panel (panel-operacion.html › #mNtf) marca cada aviso como
   leído al tocarlo. Hasta ahora eso vivía en el navegador; desde esta
   migración se guarda en el servidor, por cuenta:

     $(ESQUEMA).notificacion_leida
         Un aviso leído suelto (más nuevo que notificacion_usuario.leido_hasta).
         «Marcar todo como leído» avanza leido_hasta y borra las filas que
         quedan cubiertas, así que la tabla se mantiene chica.

     $(ESQUEMA).notificacion_usuario.sonido
         «Sonido al llegar un aviso», que ahora sigue a la cuenta y no al equipo.

   Solo agrega una tabla y una columna con valor por defecto: no cambia ninguna
   fila existente.

   Aplícala ANTES de desplegar la app nueva: la app exige la versión 50 (esta
   y la 050).

   Requisito: tener aplicada la migración 048.
   Es idempotente: se puede correr varias veces sin romper nada.

   Uso:  node scripts/migrar.mjs --aplicar
   Para revertir: sql/migracion-049-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 48)
    THROW 50049, 'Falta aplicar la migración 048 antes que esta.', 1;
GO

BEGIN TRANSACTION;

IF OBJECT_ID('$(ESQUEMA).notificacion_leida', 'U') IS NULL
    CREATE TABLE $(ESQUEMA).notificacion_leida (
        usuario_id    bigint        NOT NULL,
        actividad_id  bigint        NOT NULL,
        leida_en      datetime2(0)  NOT NULL CONSTRAINT df_notificacion_leida_en DEFAULT (SYSDATETIME()),
        CONSTRAINT pk_notificacion_leida PRIMARY KEY (usuario_id, actividad_id)
    );

IF COL_LENGTH('$(ESQUEMA).notificacion_usuario', 'sonido') IS NULL
    ALTER TABLE $(ESQUEMA).notificacion_usuario
      ADD sonido bit NOT NULL CONSTRAINT df_notif_usuario_sonido DEFAULT (0);

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 49)
    INSERT INTO $(ESQUEMA).schema_version (version, descripcion)
    VALUES (49, N'Campanita: avisos leídos uno a uno y sonido por cuenta');

COMMIT;
GO

PRINT 'Migración 049 aplicada.';
GO
