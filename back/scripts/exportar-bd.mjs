// Genera replica.sql (en la raíz): un solo script que recrea la base de datos en
// un PostgreSQL VACÍO: estructura (db.sql) + el catálogo que hay hoy en la base
// de DATABASE_URL.        npm run exportar-bd
//
// NO exporta datos de clientes (usuarios, pedidos, pagos, direcciones, correos,
// sesiones ni bitácora): el repositorio no debe guardar datos personales. Las
// cuentas de prueba son las que crea db.sql.
import fs from "node:fs";
import { pool } from "../src/db.js";

const raiz = new URL("../../", import.meta.url);

// tabla → columnas a copiar y columna que identifica la fila
const TABLAS = [
  ["categoria", "id nombre descripcion imagen", "id"],
  ["producto", "id nombre descripcion precio stock imagen categoria_id activo sku stock_minimo", "id"],
  ["cupon", "codigo descripcion tipo valor minimo_compra usos_maximos usos_por_cliente vigente_desde vigente_hasta activo", "codigo"],
  ["configuracion", "clave valor", "clave"],
  ["proveedor", "nombre activo", null],
];

const literal = (v) => (v === null ? "NULL" : pool.Client.prototype.escapeLiteral(v));

let datos = "";
for (const [tabla, lista, clave] of TABLAS) {
  const columnas = lista.split(" ");
  // ::text en todo: PostgreSQL vuelve a convertir cada texto al tipo de la columna.
  const { rows } = await pool.query(
    `SELECT ${columnas.map((c) => `${c}::text AS ${c}`).join(", ")} FROM ${tabla} ORDER BY ${clave ?? "id"}`
  );
  if (!rows.length) continue;
  const conflicto = clave
    ? `(${clave}) DO UPDATE SET ${columnas.filter((c) => c !== clave).map((c) => `${c} = EXCLUDED.${c}`).join(", ")}`
    : "DO NOTHING";
  datos +=
    `\nINSERT INTO ${tabla} (${columnas.join(", ")}) VALUES\n` +
    rows.map((f) => `  (${columnas.map((c) => literal(f[c])).join(", ")})`).join(",\n") +
    `\nON CONFLICT ${conflicto};\n`;
  console.log(`${tabla}: ${rows.length}`);
}
await pool.end();

const salida = `-- ============================================================
-- replica.sql — Réplica de la base de datos de VinyLink (PostgreSQL)
-- Generado con "npm run exportar-bd" (back/). No editar a mano.
--
-- Uso, sobre una base NUEVA y vacía:
--   psql "postgresql://usuario:password@host/base" -v ON_ERROR_STOP=1 -f replica.sql
-- o pegando todo el archivo en el SQL Editor de Neon.
--
-- Cuentas de prueba: admin@tienda.com / admin123, invitado@tienda.com / invitado123
-- ============================================================

-- Seguro: si la base ya tiene la tienda, se detiene para no pisar sus datos.
DO $$
BEGIN
  IF to_regclass('producto') IS NOT NULL THEN
    RAISE EXCEPTION 'replica.sql solo se ejecuta en una base vacía';
  END IF;
END $$;

-- ############ 1. Estructura y datos iniciales (db.sql) ############

${fs.readFileSync(new URL("db.sql", raiz), "utf8").replace(/\r\n/g, "\n").trim()}

-- ############ 2. Catálogo actual ############
${datos}
SELECT setval(pg_get_serial_sequence('categoria', 'id'), (SELECT max(id) FROM categoria));
SELECT setval(pg_get_serial_sequence('producto', 'id'), (SELECT max(id) FROM producto));

-- El inventario inicial queda igual al stock copiado.
DELETE FROM movimiento_inventario;
INSERT INTO movimiento_inventario (producto_id, tipo, cantidad, stock_resultante, motivo)
SELECT id, 'inicial', stock, stock, 'Inventario inicial' FROM producto;
`;
fs.writeFileSync(new URL("replica.sql", raiz), salida);
console.log("Listo: replica.sql");
