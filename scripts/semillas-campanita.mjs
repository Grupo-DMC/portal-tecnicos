// Siembra en la base LOCAL de comparación (dmc_test_demo0001) la actividad de la campanita
// de la demo (NTF de panel-operacion.html): hoy, ayer y antes, con 3 avisos sin leer para
// doble.e2e@example.com y tres «Mis cambios» suyos. Borra la actividad anterior de esa base.
// Uso: node scripts/semillas-campanita.mjs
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

const S = "tecnico", SEG = "seguridad";
const yo = (await pool.request().query(`SELECT id FROM ${SEG}.usuario WHERE email = 'doble.e2e@example.com'`)).recordset[0].id;
const folios = (await pool.request().query(`SELECT TOP 6 folio FROM ${S}.visita ORDER BY id DESC`)).recordset.map((r) => r.folio);
const f = (i) => folios[i % folios.length];
const tecMail = (await pool.request().query(`SELECT TOP 1 email FROM ${SEG}.usuario WHERE tecnico_id IS NOT NULL AND email <> 'doble.e2e@example.com' ORDER BY id`)).recordset[0]?.email ?? "rdiaz@example.com";

// [tipo, actor, deTecnico, texto, detalle, enlace, hace (minutos) | [días, "HH:MM"], propia]
const hoy = (hm) => [0, hm], ayer = (hm) => [1, hm], antes = (hm) => [2, hm];
const FILAS = [
  ["tecnico.cierre", "Manuel Zambrano", true, `completó la visita ${f(5)} y cerró el acta`, null, `/admin/visitas/${f(5)}`, antes("18:14")],
  ["visita.eliminacion", "Tú", false, `eliminó 5 visitas a la vez`, `${f(3)}, ${f(4)} y 3 más (registros de prueba)`, "/admin/visitas", ayer("12:35"), true],
  ["tecnico.cierre", "Manuel Zambrano", true, `completó la visita ${f(1)} y cerró el acta`, null, `/admin/visitas/${f(1)}`, ayer("12:40")],
  ["tecnico.inicio", "Manuel Zambrano", true, `inició la visita ${f(0)}`, null, `/admin/visitas/${f(0)}`, ayer("15:56")],
  ["problema.alta", "Manuel Zambrano", true, `levantó 1 problema en ${f(0)}`, null, "/admin/problemas", ayer("16:01")],
  ["tecnico.cierre", "Manuel Zambrano", true, `completó la visita ${f(0)} y cerró el acta`, null, `/admin/visitas/${f(0)}`, ayer("16:02")],
  ["LEIDO"],
  ["tecnico.estado", null, false, `canceló por plazo la visita ${f(2)}`, null, `/admin/visitas/${f(2)}`, hoy("00:05")],
  ["tecnico.pedido", "Manuel Zambrano", true, `pide permiso para corregir el acta ${f(1)}`, null, `/admin/visitas/${f(1)}`, hoy("08:41")],
  ["cuenta.password", null, false, "Se pidió una contraseña nueva", tecMail, "/admin/usuarios?vista=contrasenas", hoy("09:12")],
  ["visita.alta", "Tú", false, `agendó la visita ${f(4)}`, null, `/admin/visitas/${f(4)}`, hoy("09:30"), true],
  ["visita.cambio", "Tú", false, "reprogramó 3 visitas a la vez", `${f(0)}, ${f(1)}, ${f(2)}`, "/admin/visitas", 42, true],
  ["tecnico.inicio", "Richard Diaz", true, `inició la visita ${f(3)}`, null, `/admin/visitas/${f(3)}`, 12],
];

await pool.request().batch(`DELETE FROM ${S}.notificacion_leida; DELETE FROM ${S}.actividad;`);
let leidoHasta = 0;
for (const fila of FILAS) {
  if (fila[0] === "LEIDO") { leidoHasta = (await pool.request().query(`SELECT ISNULL(MAX(id),0) AS id FROM ${S}.actividad`)).recordset[0].id; continue; }
  const [tipo, actor, tec, texto, detalle, enlace, cuando, propia] = fila;
  const creado = typeof cuando === "number"
    ? `DATEADD(minute, -${cuando}, SYSDATETIME())`
    : `DATEADD(minute, ${Number(cuando[1].slice(0, 2)) * 60 + Number(cuando[1].slice(3))}, CAST(CAST(DATEADD(day, -${cuando[0]}, SYSDATETIME()) AS date) AS datetime2(0)))`;
  await pool.request()
    .input("tipo", tipo).input("actorId", propia ? yo : null).input("actor", propia ? "Doble E2e" : actor)
    .input("tec", tec ? 1 : 0).input("texto", texto).input("detalle", detalle).input("enlace", enlace)
    .query(`INSERT INTO ${S}.actividad (tipo, actor_usuario_id, actor_nombre, de_tecnico, texto, detalle, enlace, creado_en)
            VALUES (@tipo, @actorId, @actor, @tec, @texto,
                    -- Como registrarActividad: sin detalle, la sucursal de la visita del enlace.
                    COALESCE(@detalle, (SELECT TOP 1 CONCAT(c.nombre_fantasia, N', ', s.nombre) FROM ${S}.visita v
                                          JOIN clientes.sucursal s ON s.id = v.sucursal_id JOIN clientes.cliente c ON c.id = s.cliente_id
                                         WHERE @enlace LIKE N'/admin/visitas/%' AND v.folio = SUBSTRING(@enlace, 16, 20))),
                    @enlace, ${creado})`);
}
await pool.request().input("u", yo).input("h", leidoHasta).query(`
  MERGE ${S}.notificacion_usuario AS d USING (SELECT @u AS usuario_id) AS o ON d.usuario_id = o.usuario_id
   WHEN MATCHED THEN UPDATE SET leido_hasta = @h, ver_propios = 1, sonido = 0
   WHEN NOT MATCHED THEN INSERT (usuario_id, leido_hasta) VALUES (@u, @h);
  DELETE FROM ${S}.notificacion_preferencia WHERE usuario_id = @u;`);
await pool.close();
console.log(`Sembradas ${FILAS.length - 1} actividades; leído hasta ${leidoHasta}.`);
