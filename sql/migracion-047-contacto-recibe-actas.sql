/* =====================================================================
   DMC Contingencia · migración 047 — «Recibe las actas por correo» en el contacto
   Microsoft SQL Server 2022 · esquema $(ESQUEMA)

   El formulario de contacto de la ficha del cliente (panel-operacion.html ›
   #mCon) marca si la persona recibe las actas por correo. Hasta ahora no había
   dónde guardarlo: se agrega contacto.recibe_actas, un bit que arranca en 0
   (nadie la recibe hasta que se marque). Si $(ESQUEMA).contacto es un sinónimo
   (DMC_Core: apunta a clientes.contacto), se altera la tabla a la que apunta.

   Solo agrega una columna con valor por defecto: no cambia ninguna fila ni
   ningún valor existente. Por ahora la app solo la guarda y la muestra; el
   envío de actas no la usa todavía.

   Aplícala ANTES de desplegar la app nueva: la app exige la versión 47.

   Requisito: tener aplicada la migración 046.
   Es idempotente: se puede correr varias veces sin romper nada.

   Uso:  node scripts/migrar.mjs --aplicar
         (o sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-047-contacto-recibe-actas.sql)
   Para revertir: sql/migracion-047-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 46)
    THROW 50047, 'Falta aplicar la migración 046 antes que esta.', 1;
GO

BEGIN TRANSACTION;

-- En DMC_Core, $(ESQUEMA).contacto es un sinónimo de la tabla de clientes
-- (clientes.contacto): se altera la tabla real.
DECLARE @tabla nvarchar(400) = N'$(ESQUEMA).contacto';
SELECT @tabla = base_object_name FROM sys.synonyms WHERE object_id = OBJECT_ID(N'$(ESQUEMA).contacto');
IF COL_LENGTH(@tabla, 'recibe_actas') IS NULL
    EXEC (N'ALTER TABLE ' + @tabla + N' ADD recibe_actas bit NOT NULL CONSTRAINT df_contacto_recibe_actas DEFAULT (0);');

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 47)
    INSERT INTO $(ESQUEMA).schema_version (version, descripcion)
    VALUES (47, N'Contacto: recibe las actas por correo');

COMMIT;
GO
