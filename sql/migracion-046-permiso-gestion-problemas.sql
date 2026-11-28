/* =====================================================================
   DMC Contingencia · migración 046 — permiso propio para la gestión de problemas
   Microsoft SQL Server 2022 · esquema $(ESQUEMA)

   «Marcar el checklist de gestión» de Problemas pasa a ser un permiso aparte
   (problemas.gestionar), como en la demo del panel. Hasta ahora lo daba
   «Cambiar estado y tipo» (problemas.editar): cada rol que tiene ese permiso
   recibe el nuevo, así que nadie pierde lo que ya podía hacer.

   Los permisos de «Contactos» y «Reagendas y pendientes» ya no se ofrecen en
   el editor de roles: los contactos se ven y se editan con la ficha de cliente
   o de sucursal. Las filas que ya existan en $(ESQUEMA).rol_permiso no estorban (la
   app descarta lo que no está en su catálogo) y se dejan como están.

   Aplícala ANTES de desplegar la app nueva: la app exige la versión 46 y,
   sin el permiso, los roles no podrían marcar la gestión de problemas.

   Requisito: tener aplicada la migración 045.
   Es idempotente: se puede correr varias veces sin romper nada.

   Uso:  node scripts/migrar.mjs --aplicar
         (o sqlcmd -S servidor -d <base> -v ESQUEMA=tecnico -i sql/migracion-046-permiso-gestion-problemas.sql)
   Para revertir: sql/migracion-046-revertir.sql
   ===================================================================== */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 45)
    THROW 50046, 'Falta aplicar la migración 045 antes que esta.', 1;
GO

BEGIN TRANSACTION;

INSERT INTO $(ESQUEMA).rol_permiso (rol_id, permiso)
SELECT rp.rol_id, 'problemas.gestionar'
  FROM $(ESQUEMA).rol_permiso rp
 WHERE rp.permiso = 'problemas.editar'
   AND NOT EXISTS (SELECT 1 FROM $(ESQUEMA).rol_permiso x
                    WHERE x.rol_id = rp.rol_id AND x.permiso = 'problemas.gestionar');

IF NOT EXISTS (SELECT 1 FROM $(ESQUEMA).schema_version WHERE version = 46)
    INSERT INTO $(ESQUEMA).schema_version (version, descripcion)
    VALUES (46, N'Permiso problemas.gestionar: el checklist de gestión de Problemas');

COMMIT;
GO
