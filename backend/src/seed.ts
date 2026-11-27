import argon2 from 'argon2';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pool } from './db';

const demoUsers = [
  { rut: '11.111.111-1', nombre: 'Operario Demo', email: 'operario@kotoduo.cl', password: 'Taller2026*', rol: 'OPERARIO' },
  { rut: '22.222.222-2', nombre: 'Bianca Encargada', email: 'bianca@kotoduo.cl', password: 'AdminKoto2026!', rol: 'ENCARGADA' },
  { rut: '33.333.333-3', nombre: 'Vendedor Demo', email: 'vendedor@kotoduo.cl', password: 'Ventas2026*', rol: 'VENDEDOR' },
  { rut: '44.444.444-4', nombre: 'Rene Administrador', email: 'rene@kotoduo.cl', password: 'AdminOps2026!', rol: 'ADMIN_OPERATIVO' },
  { rut: '55.555.555-5', nombre: 'Administrador TI', email: 'admin@kotoduo.cl', password: 'SecAdmin2026!', rol: 'ADMIN_TI' }
] as const;

export async function initializeAndSeed(): Promise<void> {
  const schema = await readFile(resolve(__dirname, '../sql/init.sql'), 'utf8');
  await pool.query(schema);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const user of demoUsers) {
      const password_hash = await argon2.hash(user.password, { type: argon2.argon2id });
      await client.query(
        `INSERT INTO usuario (rut, nombre, email, password_hash, rol)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING`,
        [user.rut, user.nombre, user.email, password_hash, user.rol]
      );
    }

    await client.query(
      `INSERT INTO cliente (rut, razon_social, telefono, email)
       VALUES ('76.123.456-7', 'Cliente Kotoduo Demo', '+56 9 1111 2222', 'cliente@kotoduo.cl')
       ON CONFLICT (rut) DO NOTHING`
    );
    await client.query(
      `INSERT INTO categoria_insumo (nombre)
       VALUES ('Hilos Industriales'), ('Vinilos Adhesivos')
       ON CONFLICT (nombre) DO NOTHING`
    );
    await client.query(
      `INSERT INTO insumo (id_categoria, codigo_sku, nombre, stock_actual, stock_minimo, unidad_medida, costo_unitario)
       SELECT id_categoria, 'HIL-POLY-NEG', 'Hilo Poliéster Negro Bobina 5000m', 15.00, 3.00, 'bobina', 4500.00
       FROM categoria_insumo WHERE nombre = 'Hilos Industriales'
       ON CONFLICT (codigo_sku) DO NOTHING`
    );

    const seeded = await client.query(
      `SELECT
         (SELECT id_cliente FROM cliente WHERE rut = '76.123.456-7') AS id_cliente,
         (SELECT id_usuario FROM usuario WHERE email = 'vendedor@kotoduo.cl') AS id_vendedor,
         (SELECT id_usuario FROM usuario WHERE email = 'operario@kotoduo.cl') AS id_operario,
         (SELECT id_usuario FROM usuario WHERE email = 'bianca@kotoduo.cl') AS id_encargada`
    );
    const { id_cliente, id_vendedor, id_operario, id_encargada } = seeded.rows[0];
    const orders = [
      ['OT-2026-00452', id_operario, 'BORDADO', 'INGRESADA', false],
      ['OT-2026-00453', id_operario, 'CONFECCION', 'EN_PROCESO', false],
      ['OT-2026-00454', id_encargada, 'SUBLIMACION', 'INGRESADA', true],
      ['OT-2026-00455', id_encargada, 'GRAN_FORMATO', 'PAUSADA', false]
    ] as const;

    for (const [codigo, id_operario_asignado, linea, estado, material_cliente] of orders) {
      const inserted = await client.query(
        `INSERT INTO orden_trabajo
           (codigo_ot, id_cliente, id_vendedor, id_operario_asignado, linea_produccion, estado, fecha_compromiso, material_cliente)
         VALUES ($1, $2, $3, $4, $5, $6, '2026-12-15', $7)
         ON CONFLICT (codigo_ot) DO NOTHING
         RETURNING id_orden`,
        [codigo, id_cliente, id_vendedor, id_operario_asignado, linea, estado, material_cliente]
      );
      if (inserted.rowCount) {
        await client.query(
          `INSERT INTO item_orden (id_orden, descripcion, cantidad, precio_unitario)
           VALUES ($1, 'Producto de demostración', 10, 2500)`,
          [inserted.rows[0].id_orden]
        );
      }
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  initializeAndSeed()
    .then(() => pool.end())
    .catch(async (error: unknown) => {
      console.error('Database initialization and seed failed', error);
      await pool.end();
      process.exitCode = 1;
    });
}
