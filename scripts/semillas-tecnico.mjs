// Siembra en la base LOCAL de comparación (dmc_test_demo0001) las visitas del técnico de la demo
// (panel-operacion.html › TP_ME y sus visitas) para doble.e2e@example.com: una en curso desde hace
// 23 minutos, dos más de hoy (una con ayudante), una de hoy donde va de ayudante, una atrasada de ayer,
// una de mañana, cinco completadas con acta (trabajos, problemas, fotos, video interno, firma) y una
// cancelada. Las visitas que ya tenía ese técnico pasan a otro técnico. Fechas relativas a hoy.
// Uso: node scripts/semillas-tecnico.mjs
import { readFileSync } from "node:fs";
import sql from "mssql";

const env = Object.fromEntries(
  readFileSync(".env.test", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim()]; })
);
if (!/^(localhost|127\.0\.0\.1)$/.test(env.TEST_DB_SERVER ?? "")) throw new Error("La base de comparación tiene que ser local.");
const pool = await new sql.ConnectionPool({
  server: env.TEST_DB_SERVER, port: Number(env.TEST_DB_PORT ?? 1433), database: "dmc_test_demo0001",
  user: env.TEST_DB_USER, password: env.TEST_DB_PASSWORD, options: { encrypt: true, trustServerCertificate: true },
}).connect();
const S = "tecnico", SEG = "seguridad", CLI = "clientes";
const uno = async (q) => (await pool.request().query(q)).recordset[0];
const yo = Number((await uno(`SELECT tecnico_id AS id FROM ${SEG}.usuario WHERE email = 'doble.e2e@example.com'`)).id);
const usuario = Number((await uno(`SELECT id FROM ${SEG}.usuario WHERE email = 'doble.e2e@example.com'`)).id);
const alexis = Number((await uno(`SELECT id FROM ${S}.tecnico WHERE nombres = N'Alexis' AND apellido_paterno = N'Abarzua'`)).id);
const manuel = Number((await uno(`SELECT id FROM ${S}.tecnico WHERE nombres = N'Manuel' AND apellido_paterno = N'Zambrano'`)).id);
const otro = Number((await uno(`SELECT TOP 1 id FROM ${S}.tecnico WHERE activo = 1 AND id NOT IN (${yo}, ${alexis}, ${manuel}) ORDER BY id`)).id);
const sucs = (await pool.request().query(`SELECT TOP 10 s.id, s.cliente_id FROM ${S}.sucursal s WHERE s.activo = 1 AND s.mall_id IS NOT NULL ORDER BY s.id`)).recordset;
const foto = readFileSync("public/DMC-logo.png");

// Las visitas anteriores de este técnico quedan en otro (sin chocar con su ayudante); las de
// una siembra anterior se dan de baja.
await pool.request().batch(`
  UPDATE ${S}.visita SET activo = 0 WHERE indicaciones_acceso = N'[semilla-tecnico]';
  UPDATE ${S}.visita SET tecnico_ayudante_id = NULL WHERE tecnico_ayudante_id = ${yo} OR (tecnico_id = ${yo} AND tecnico_ayudante_id = ${otro});
  UPDATE ${S}.visita SET tecnico_id = ${otro} WHERE tecnico_id = ${yo};`);

const q = (t) => (t == null ? "NULL" : `N'${String(t).replace(/'/g, "''")}'`);
const dia = (n) => `CAST(DATEADD(day, ${n}, CAST(SYSDATETIME() AS date)) AS date)`;
const hora = (n, hm) => `DATEADD(minute, ${Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))}, CAST(${dia(n)} AS datetime2(0)))`;

// [offset, hora, sucursal#, titular, ayudante, motivo, estado, trabajo, contacto, extra]
const V = [
  [0, "09:30", 0, yo, null, "VISITA_DE_CALIBRACION", "EN_CURSO", "Calibrar las antenas de la entrada: el guardia dice que suenan sin motivo desde el lunes.", ["Javiera Soto", "Jefe de tienda", "+56 9 6620 1188"]],
  [0, "12:00", 1, yo, null, "REVISION_DE_CONDICIONES_LOCA", "PROGRAMADA", "Revisar piso, distancias y cableado antes de la instalación de diciembre.", ["Felipe Mora", "Jefe de tienda", "+56 9 5531 0042"]],
  [0, "16:30", 2, yo, alexis, "INSTALACION_DE_ANTENAS", "PROGRAMADA", "Instalar 2 antenas nuevas en el acceso principal. El material va en la camioneta.", null],
  [0, "18:00", 3, manuel, yo, "RE_INSTALACION_DE_ANTENAS", "PROGRAMADA", "Volver a instalar las antenas después de la remodelación del local.", null],
  [-1, "15:00", 4, yo, null, "VISITA_DE_CALIBRACION", "PROGRAMADA", "La antena de la salida no detecta etiquetas duras.", null],
  [1, "10:00", 5, yo, null, "DES_INSTALACION_DE_ANTENAS", "PROGRAMADA", "Retirar las antenas: la tienda cierra a fin de mes.", null],
  [-1, null, 6, yo, null, "VISITA_DE_CALIBRACION", "COMPLETADA", "Calibrar antenas y revisar las placas.", null, { ini: "11:05", fin: "11:42", trabajos: [["CAMBIO_ACCESORIOS", 2], ["CONECTIVIDAD_ANTENAS", 2], ["MODELO_ANTENA", 3]], obs: "Las antenas quedaron calibradas. La placa RX de la antena 2 está al límite.", prob: ["PLACAS_CON_PROBLEMA", "Cables pelados detrás del mesón; se cambiaron.", "RESUELTO"], fotos: 3, interno: ["INT_1", "Conviene cambiar la placa RX antes de diciembre; la tienda tiene mucho flujo."], firma: ["Ana Gutiérrez", "16.842.335-1", "Jefe de tienda"] }],
  [-4, null, 7, yo, null, "VISITA_DE_CALIBRACION", "COMPLETADA", "Calibración mensual.", null, { ini: "10:12", fin: "10:31", trabajos: [["CONECTIVIDAD_ANTENAS", 1]], fotos: 2, firma: ["Pablo Rivas", "18.120.904-6", "Sub Jefe de tienda"] }],
  [-7, null, 8, yo, null, "VISITA_DE_CALIBRACION", "COMPLETADA", "Revisar sensibilidad.", null, { ini: "15:51", fin: "15:59", trabajos: [["CAMBIO_PLACAS", 1]], prob: ["ANTENA_CON_PROBLEMA", "La antena 1 tiene la carcasa rota.", "ABIERTO"], fotos: 3, firma: ["Rocío Pérez", "19.553.771-2", "Vendedor"] }],
  [-25, null, 9, yo, null, "INSTALACION_DE_ANTENAS", "COMPLETADA", "Instalar antena nueva y calibrar la existente.", null, { ini: "09:37", fin: "10:00", trabajos: [["MODELO_ANTENA", 1], ["CONECTIVIDAD_ANTENAS", 1]], fotos: 4, firma: ["Marta León", "12.334.565-K", "Jefe de tienda"] }],
  [-31, null, 0, yo, null, "VISITA_DE_CALIBRACION", "COMPLETADA", "Calibración.", null, { ini: "17:10", fin: "17:26", trabajos: [["CAMBIO_ACCESORIOS", 1]], prob: ["ANTENA_NO_DETECTA", "La antena de la salida no detecta etiquetas duras por el costado izquierdo.", "ABIERTO"], fotos: 2, firma: ["Javiera Soto", "17.402.118-3", "Jefe de tienda"] }],
  [-2, "11:00", 1, yo, null, "VISITA_DE_CALIBRACION", "CANCELADA", "Calibración.", null, { motivo: "La tienda cerró por inventario." }],
];

let enCursoId = null, problemaAbiertoId = null;
for (const [off, hm, si, tit, ayu, mot, estado, trabajo, contacto, x = {}] of V) {
  const s = sucs[si % sucs.length];
  const r = await pool.request().query(`
    DECLARE @id bigint;
    INSERT INTO ${S}.visita (cliente_id, sucursal_id, tecnico_id, tecnico_ayudante_id, motivo_codigo, estado, fecha_programada, hora_programada,
                             trabajo_solicitado, indicaciones_acceso, responsable_nombre, responsable_cargo, responsable_telefono, creada_por, creado_en)
    VALUES (${s.cliente_id}, ${s.id}, ${tit}, ${ayu ?? "NULL"}, '${mot}', 'PROGRAMADA', ${dia(off)}, ${hm ? `'${hm}'` : "NULL"},
            ${q(trabajo)}, N'[semilla-tecnico]', ${q(contacto?.[0])}, ${q(contacto?.[1])}, ${q(contacto?.[2])}, ${usuario}, DATEADD(day, ${Math.min(off, 0) - 3}, SYSDATETIME()));
    SET @id = SCOPE_IDENTITY();
    INSERT INTO ${S}.visita_motivo (visita_id, motivo_codigo, orden) VALUES (@id, '${mot}', 0);
    SELECT @id AS id;`);
  const id = Number(r.recordset[0].id);
  const run = (b) => pool.request().input("foto", sql.VarBinary(sql.MAX), foto).batch(`DECLARE @id bigint = ${id}, @t bigint, @p bigint;\n${b}`);
  if (estado === "EN_CURSO") {
    enCursoId = id;
    await run(`UPDATE ${S}.visita SET estado = 'EN_CURSO' WHERE id = @id;
      INSERT INTO ${S}.visita_ejecucion (visita_id, hora_inicio, responsable_nombre) VALUES (@id, DATEADD(minute, -23, SYSDATETIME()), N'Por registrar');`);
  }
  if (estado === "CANCELADA") {
    await run(`UPDATE ${S}.visita SET estado = 'CANCELADA' WHERE id = @id;
      UPDATE ${S}.visita_estado_historial SET motivo = ${q(x.motivo)}, origen = 'MOVIL', tecnico_id = ${yo} WHERE visita_id = @id AND estado = 'CANCELADA';`);
  }
  if (estado === "COMPLETADA") {
    let b = `
      INSERT INTO ${S}.visita_ejecucion (visita_id, hora_inicio, hora_termino, responsable_nombre, responsable_rut, responsable_cargo, motivo_real_codigo, observaciones, comentario_interno, dispositivo)
      VALUES (@id, ${hora(off, x.ini)}, ${hora(off, x.fin)}, ${q(x.firma[0])}, '${x.firma[1]}', ${q(x.firma[2])}, '${mot}', ${q(x.obs)}, ${q(x.interno?.[1])}, N'Android 14');
      INSERT INTO ${S}.visita_motivo (visita_id, motivo_codigo, ambito, orden) VALUES (@id, '${mot}', 'REAL', 0);`;
    for (const [k, [cod, n]] of x.trabajos.entries()) {
      b += `
      INSERT INTO ${S}.visita_trabajo (visita_id, trabajo_codigo, motivo_codigo, orden) VALUES (@id, '${cod}', '${mot}', ${k + 1});
      SET @t = SCOPE_IDENTITY();
      INSERT INTO ${S}.visita_trabajo_subtrabajo (visita_trabajo_id, etiqueta, cantidad, orden)
        SELECT TOP 1 @t, s.etiqueta, ${n}, 0 FROM ${S}.catalogo_trabajo_subtrabajo s JOIN ${S}.catalogo_trabajo t ON t.id = s.trabajo_id WHERE t.codigo = '${cod}' ORDER BY s.orden;`;
    }
    if (x.prob) {
      b += `
      INSERT INTO ${S}.problema (visita_id, tipo_codigo, estado, descripcion, resuelto_en, creado_en) VALUES (@id, '${x.prob[0]}', '${x.prob[2]}', ${q(x.prob[1])}, ${x.prob[2] === "RESUELTO" ? hora(off, x.fin) : "NULL"}, ${hora(off, x.fin)});
      SET @p = SCOPE_IDENTITY();
      SELECT @p AS problema;`;
    }
    for (let i = 0; i < x.fotos; i++)
      b += `\nINSERT INTO ${S}.visita_foto (visita_id, archivo_url, contenido, mime, bytes, orden, tomada_en) VALUES (@id, N'x', @foto, 'image/png', ${foto.length}, ${i}, ${hora(off, x.fin)});`;
    if (x.interno) {
      b += `\nINSERT INTO ${S}.visita_interno (visita_id, interno_codigo) VALUES (@id, '${x.interno[0]}');
      INSERT INTO ${S}.visita_foto (visita_id, archivo_url, contenido, mime, bytes, orden, tomada_en, interno) VALUES (@id, N'x', @foto, 'image/png', ${foto.length}, 9, ${hora(off, x.fin)}, 1);`;
    }
    b += `
      UPDATE ${S}.visita_foto SET archivo_url = CONCAT('/api/visita/foto/', CAST(id AS varchar(20))) WHERE visita_id = @id;
      INSERT INTO ${S}.visita_firma (visita_id, rol, nombre, rut, imagen_url, contenido, firmado_en) VALUES (@id, 'TIENDA', ${q(x.firma[0])}, '${x.firma[1]}', N'', @foto, ${hora(off, x.fin)});
      UPDATE ${S}.visita_firma SET imagen_url = CONCAT('/api/visita/firma/', CAST(id AS varchar(20))) WHERE visita_id = @id;
      UPDATE ${S}.visita SET estado = 'EN_CURSO' WHERE id = @id;
      UPDATE ${S}.visita SET estado = 'COMPLETADA' WHERE id = @id;
      UPDATE ${S}.visita_estado_historial SET tecnico_id = ${yo}, origen = 'MOVIL', ocurrido_en = ${hora(off, x.fin)} WHERE visita_id = @id;`;
    const res = await run(b);
    const p = res.recordsets?.find((rs) => rs[0]?.problema)?.[0]?.problema;
    if (p && x.prob[2] === "ABIERTO" && off === -31) problemaAbiertoId = Number(p);
  }
}
// Lo que la visita en curso viene a resolver: el problema abierto de la visita anterior al mismo local.
if (enCursoId && problemaAbiertoId) {
  await pool.request().batch(`INSERT INTO ${S}.problema_visita_resolucion (problema_id, visita_id, agendado_por) VALUES (${problemaAbiertoId}, ${enCursoId}, ${usuario});`);
}
// La última cerrada se puede corregir: su plazo vence mañana (un día después del cierre de hoy).
await pool.request().batch(`
  DECLARE @v bigint = (SELECT TOP 1 v.id FROM ${S}.visita v WHERE v.tecnico_id = ${yo} AND v.estado = 'COMPLETADA' ORDER BY v.fecha_programada DESC);
  UPDATE ${S}.visita_ejecucion SET hora_termino = DATEADD(minute, -30, SYSDATETIME()) WHERE visita_id = @v;`);
console.log(`Listo: ${V.length} visitas para el técnico ${yo} (doble.e2e).`);
await pool.close();
