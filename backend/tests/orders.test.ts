import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../src/app';
import { closeDatabases, connectMongo, pool } from '../src/db';
import { initializeAndSeed } from '../src/seed';

async function login(email: string, password: string): Promise<string> {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });
  expect(response.status).toBe(200);
  return response.body.accessToken as string;
}

async function getOrderId(code: string): Promise<number> {
  const result = await pool.query('SELECT id_orden FROM orden_trabajo WHERE codigo_ot = $1', [code]);
  return result.rows[0].id_orden as number;
}

describe('Kotoduo production API acceptance cases', () => {
  beforeAll(async () => {
    await connectMongo();
    await initializeAndSeed();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE consumo_insumo RESTART IDENTITY');
    await pool.query("UPDATE insumo SET stock_actual = 15 WHERE codigo_sku = 'HIL-POLY-NEG'");
    await pool.query(
      `UPDATE orden_trabajo SET estado = CASE codigo_ot
         WHEN 'OT-2026-00452' THEN 'INGRESADA'
         WHEN 'OT-2026-00453' THEN 'EN_PROCESO'
         WHEN 'OT-2026-00454' THEN 'INGRESADA'
         ELSE 'PAUSADA' END`
    );
    await pool.query('UPDATE usuario SET failed_attempts = 0, locked_until = NULL');
    const database = mongoose.connection.db;
    if (database) {
      await database.collection('audit_logs').deleteMany({});
    }
  });

  afterAll(async () => {
    await closeDatabases();
  });

  test('CP-01: operario lista exclusivamente sus órdenes asignadas', async () => {
    const token = await login('operario@kotoduo.cl', 'Taller2026*');
    const response = await request(app)
      .get('/api/v1/ordenes')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body.data).toHaveLength(2);
    expect(response.body.data.map((order: { codigo_ot: string }) => order.codigo_ot).sort())
      .toEqual(['OT-2026-00452', 'OT-2026-00453']);
  });

  test('CP-02: el consumo resta stock atómicamente y queda registrado', async () => {
    const token = await login('operario@kotoduo.cl', 'Taller2026*');
    const [{ id_orden: orderId }, { id_insumo: materialId }] = await Promise.all([
      pool.query("SELECT id_orden FROM orden_trabajo WHERE codigo_ot = 'OT-2026-00452'")
        .then((result) => result.rows),
      pool.query("SELECT id_insumo FROM insumo WHERE codigo_sku = 'HIL-POLY-NEG'")
        .then((result) => result.rows)
    ]);

    await request(app)
      .patch(`/api/v1/ordenes/${orderId}/estado`)
      .set('Authorization', `Bearer ${token}`)
      .send({ estado: 'EN_PROCESO', consumo: { id_insumo: materialId, cantidad: 2 } })
      .expect(200);

    const [stock, consumption] = await Promise.all([
      pool.query("SELECT stock_actual FROM insumo WHERE codigo_sku = 'HIL-POLY-NEG'"),
      pool.query('SELECT cantidad FROM consumo_insumo WHERE id_orden = $1 AND id_insumo = $2', [orderId, materialId])
    ]);
    expect(Number(stock.rows[0].stock_actual)).toBe(13);
    expect(consumption.rows).toHaveLength(1);
    expect(Number(consumption.rows[0].cantidad)).toBe(2);
  });

  test('CP-03: operario no puede eliminar ni cambiar una orden ajena', async () => {
    const token = await login('operario@kotoduo.cl', 'Taller2026*');
    const orderId = await getOrderId('OT-2026-00454');

    await request(app)
      .delete(`/api/v1/ordenes/${orderId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await request(app)
      .patch(`/api/v1/ordenes/${orderId}/estado`)
      .set('Authorization', `Bearer ${token}`)
      .send({ estado: 'EN_PROCESO' })
      .expect(403);
  });

  test('CP-04: cinco fallos bloquean la cuenta y el siguiente login retorna 429', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'operario@kotoduo.cl', password: 'incorrecta' })
        .expect(401);
    }

    const account = await pool.query(
      'SELECT failed_attempts, locked_until FROM usuario WHERE email = $1',
      ['operario@kotoduo.cl']
    );
    expect(account.rows[0].failed_attempts).toBe(5);
    expect(account.rows[0].locked_until).not.toBeNull();

    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'operario@kotoduo.cl', password: 'Taller2026*' })
      .expect(429);
  });

  test('CP-05: el cambio de estado registra un evento de auditoría con hash íntegro', async () => {
    const token = await login('operario@kotoduo.cl', 'Taller2026*');
    const orderId = await getOrderId('OT-2026-00452');

    await request(app)
      .patch(`/api/v1/ordenes/${orderId}/estado`)
      .set('Authorization', `Bearer ${token}`)
      .send({ estado: 'PAUSADA' })
      .expect(200);

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@kotoduo.cl', password: 'SecAdmin2026!' });
    const logs = await request(app)
      .get('/api/v1/auditoria/logs')
      .set('Authorization', `Bearer ${response.body.accessToken}`)
      .expect(200);
    const event = logs.body.data.find((entry: { event_type: string }) => entry.event_type === 'ORDEN_ESTADO_ACTUALIZADO');

    expect(event).toBeDefined();
    expect(event.integrity_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(event.entity.codigo_ot).toBe('OT-2026-00452');
  });

  test('materiales del cliente no reducen el inventario propio', async () => {
    const token = await login('bianca@kotoduo.cl', 'AdminKoto2026!');
    const orderId = await getOrderId('OT-2026-00454');
    const material = await pool.query("SELECT id_insumo FROM insumo WHERE codigo_sku = 'HIL-POLY-NEG'");

    const response = await request(app)
      .patch(`/api/v1/ordenes/${orderId}/estado`)
      .set('Authorization', `Bearer ${token}`)
      .send({ estado: 'EN_PROCESO', consumo: { id_insumo: material.rows[0].id_insumo, cantidad: 2 } })
      .expect(200);

    const stock = await pool.query("SELECT stock_actual FROM insumo WHERE codigo_sku = 'HIL-POLY-NEG'");
    expect(Number(stock.rows[0].stock_actual)).toBe(15);
    expect(response.body.mensaje).toMatch(/no se descontó stock/);
  });
});
