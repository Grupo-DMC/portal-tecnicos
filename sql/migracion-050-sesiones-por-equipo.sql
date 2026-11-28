/* =====================================================================
   DMC Contingencia · migración 050 — sesiones por equipo
   Microsoft SQL Server 2022 · esquema $(ESQUEMA)

   «Mi cuenta › Dónde tienes la sesión abierta» (panel-operacion.html) lista los
   equipos con sesión abierta y deja cerrar cada una. Cada inicio de sesión deja
   una fila aquí y su id viaja firmado en el token (campo `sid`):

     $(ESQUEMA).usuario_sesion
         id          32 caracteres hex al azar (no es secreto: el token va firmado).
         agente      el User-Agent con que se entró, para decir «Chrome en Windows».
         ip, ciudad  de dónde (la ciudad la da Vercel en x-vercel-ip-city).
         vista_en    la última actividad: avanza con el token, no con la campanita.
         cerrada_en  se cerró desde Mi cuenta, al salir o al cambiar la clave.

   IMPORTANTE: crear la tabla no cambia nada por sí solo. La app la usa solo con
   SESIONES_POR_EQUIPO=1 en el entorno; sin esa variable las sesiones funcionan
   como hasta ahora (una versión por cuenta). Encenderla en producción es una
   decisión aparte: toca el inicio de sesión.

   No tiene clave foránea a usuario: en DMC_Core usuario vive en otro esquema
   (seguridad) y las cuentas no se borran, se desactivan.

   Requisito: tener aplicada la migración 049.
   Es idempotente: se puede correr varias veces sin romper nada.

   Uso:  node scripts/migrar.mjs --aplicar
   Para revertir: sql/migracion-050-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 49)
    THROW 50050, 'Falta aplicar la migración 049 antes que esta.', 1;
GO

BEGIN TRANSACTION;

IF OBJECT_ID('$(ESQUEMA).usuario_sesion', 'U') IS NULL
BEGIN
    CREATE TABLE $(ESQUEMA).usuario_sesion (
        id          char(32)       NOT NULL,
        usuario_id  bigint         NOT NULL,
        creada_en   datetime2(0)   NOT NULL CONSTRAINT df_usuario_sesion_creada DEFAULT (SYSDATETIME()),
        vista_en    datetime2(0)   NOT NULL CONSTRAINT df_usuario_sesion_vista DEFAULT (SYSDATETIME()),
        agente      nvarchar(300)  NULL,
        ip          varchar(45)    NULL,
        ciudad      nvarchar(80)   NULL,
        cerrada_en  datetime2(0)   NULL,
        CONSTRAINT pk_usuario_sesion PRIMARY KEY (id)
    );
    CREATE INDEX ix_usuario_sesion_usuario ON $(ESQUEMA).usuario_sesion (usuario_id, vista_en DESC) WHERE cerrada_en IS NULL;
END;

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 50)
    INSERT INTO $(ESQUEMA).schema_version (version, descripcion)
    VALUES (50, N'Sesiones por equipo (Mi cuenta): usuario_sesion');

COMMIT;
GO

PRINT 'Migración 050 aplicada.';
GO
