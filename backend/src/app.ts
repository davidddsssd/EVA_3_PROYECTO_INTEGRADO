import argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type ErrorRequestHandler, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { z, ZodError } from 'zod';
import { appendAuditEvent, AuditLog } from './audit';
import { config } from './config';
import { pool } from './db';
import type { AuthRequest, AuthUser, Role } from './types';

class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

const asyncRoute = (handler: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    handler(req as AuthRequest, res).catch(next);
  };

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128)
}).strict();

const statusSchema = z.object({
  estado: z.enum(['INGRESADA', 'EN_PROCESO', 'PAUSADA', 'TERMINADA', 'ENTREGADA']),
  consumo: z.object({
    id_insumo: z.number().int().positive(),
    cantidad: z.number().positive().max(100000)
  }).optional()
}).strict();

const orderSchema = z.object({
  codigo_ot: z.string().regex(/^OT-\d{4}-\d{5}$/),
  id_cliente: z.number().int().positive(),
  id_operario_asignado: z.number().int().positive(),
  linea_produccion: z.enum(['CONFECCION', 'BORDADO', 'SUBLIMACION', 'LETREROS', 'GRAN_FORMATO']),
  fecha_compromiso: z.string().date(),
  material_cliente: z.boolean().default(false),
  descripcion: z.string().min(1).max(300),
  cantidad: z.number().positive(),
  precio_unitario: z.number().nonnegative()
}).strict();

const adjustmentSchema = z.object({
  id_insumo: z.number().int().positive(),
  cantidad: z.number().refine((value) => value !== 0),
  motivo: z.string().min(3).max(250)
}).strict();

function issueAccessToken(user: AuthUser): string {
  return jwt.sign(
    { sub: String(user.id_usuario), rut: user.rut, nombre: user.nombre, email: user.email, rol: user.rol, type: 'access' },
    config.JWT_ACCESS_SECRET,
    { expiresIn: '15m' }
  );
}

function issueRefreshToken(user: AuthUser): string {
  return jwt.sign({ sub: String(user.id_usuario), type: 'refresh' }, config.JWT_REFRESH_SECRET, { expiresIn: '7d' });
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    next(new HttpError(401, 'Se requiere autenticación'));
    return;
  }
  try {
    const payload = jwt.verify(token, config.JWT_ACCESS_SECRET) as JwtPayload & {
      sub: string; rut: string; nombre: string; email: string; rol: Role; type: string
    };
    if (payload.type !== 'access') throw new HttpError(401, 'Token inválido');
    (req as AuthRequest).user = {
      id_usuario: Number(payload.sub),
      rut: payload.rut,
      nombre: payload.nombre,
      email: payload.email,
      rol: payload.rol
    };
    next();
  } catch (error) {
    next(error instanceof HttpError ? error : new HttpError(401, 'Token inválido o expirado'));
  }
}

const allowRoles = (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const user = (req as AuthRequest).user;
    if (!user || !roles.includes(user.rol)) {
      next(new HttpError(403, 'No tiene permisos para realizar esta acción'));
      return;
    }
    next();
  };

function requireUser(req: AuthRequest): AuthUser {
  if (!req.user) throw new HttpError(401, 'Se requiere autenticación');
  return req.user;
}

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.FRONTEND_ORIGIN, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false
});

app.post('/api/v1/auth/login', loginLimiter, asyncRoute(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT id_usuario, rut, nombre, email, password_hash, rol, activo, failed_attempts, locked_until FROM usuario WHERE email = $1 FOR UPDATE',
      [email]
    );
    const record = result.rows[0];
    if (!record || !record.activo) {
      await client.query('ROLLBACK');
      throw new HttpError(401, 'Credenciales inválidas');
    }

    const now = Date.now();
    if (record.locked_until && new Date(record.locked_until).getTime() > now) {
      await client.query('ROLLBACK');
      throw new HttpError(429, 'Cuenta bloqueada temporalmente');
    }
    if (record.locked_until) {
      await client.query('UPDATE usuario SET failed_attempts = 0, locked_until = NULL WHERE id_usuario = $1', [record.id_usuario]);
    }

    const passwordMatches = await argon2.verify(record.password_hash, password);
    if (!passwordMatches) {
      await client.query(
        `UPDATE usuario
         SET failed_attempts = CASE WHEN locked_until IS NOT NULL THEN 1 ELSE failed_attempts + 1 END,
             locked_until = CASE
               WHEN (CASE WHEN locked_until IS NOT NULL THEN 1 ELSE failed_attempts + 1 END) >= 5
               THEN NOW() + INTERVAL '15 minutes' ELSE NULL END
         WHERE id_usuario = $1`,
        [record.id_usuario]
      );
      await client.query('COMMIT');
      throw new HttpError(401, 'Credenciales inválidas');
    }

    await client.query('UPDATE usuario SET failed_attempts = 0, locked_until = NULL WHERE id_usuario = $1', [record.id_usuario]);
    await client.query('COMMIT');
    const user: AuthUser = {
      id_usuario: record.id_usuario,
      rut: record.rut,
      nombre: record.nombre,
      email: record.email,
      rol: record.rol
    };
    setRefreshCookie(res, issueRefreshToken(user));
    res.json({ accessToken: issueAccessToken(user), user });
  } finally {
    client.release();
  }
}));

app.post('/api/v1/auth/refresh', asyncRoute(async (req, res) => {
  const token = req.cookies.refreshToken as string | undefined;
  if (!token) throw new HttpError(401, 'Refresh token requerido');
  let payload: JwtPayload & { sub: string; type: string };
  try {
    payload = jwt.verify(token, config.JWT_REFRESH_SECRET) as JwtPayload & { sub: string; type: string };
  } catch {
    throw new HttpError(401, 'Refresh token inválido o expirado');
  }
  if (payload.type !== 'refresh') throw new HttpError(401, 'Refresh token inválido');
  const result = await pool.query(
    'SELECT id_usuario, rut, nombre, email, rol FROM usuario WHERE id_usuario = $1 AND activo = TRUE',
    [Number(payload.sub)]
  );
  if (!result.rowCount) throw new HttpError(401, 'Usuario no disponible');
  const user = result.rows[0] as AuthUser;
  setRefreshCookie(res, issueRefreshToken(user));
  res.json({ accessToken: issueAccessToken(user), user });
}));

app.post('/api/v1/auth/logout', (_req, res) => {
  res.clearCookie('refreshToken', { httpOnly: true, sameSite: 'strict', path: '/api/v1/auth' });
  res.status(204).end();
});

app.get('/api/v1/auth/me', authenticate, (req, res) => {
  res.json({ user: requireUser(req as AuthRequest) });
});

app.get('/api/v1/ordenes', authenticate, asyncRoute(async (req, res) => {
  const user = requireUser(req);
  const result = user.rol === 'OPERARIO'
    ? await pool.query(
      `SELECT o.*, c.razon_social, u.nombre AS operario_nombre
       FROM orden_trabajo o JOIN cliente c USING (id_cliente)
       JOIN usuario u ON u.id_usuario = o.id_operario_asignado
       WHERE o.id_operario_asignado = $1 ORDER BY o.created_at DESC`,
      [user.id_usuario]
    )
    : await pool.query(
      `SELECT o.*, c.razon_social, u.nombre AS operario_nombre
       FROM orden_trabajo o JOIN cliente c USING (id_cliente)
       JOIN usuario u ON u.id_usuario = o.id_operario_asignado
       ORDER BY o.created_at DESC`
    );
  res.json({ data: result.rows });
}));

app.post('/api/v1/ordenes', authenticate, allowRoles('ENCARGADA', 'VENDEDOR'), asyncRoute(async (req, res) => {
  const user = requireUser(req);
  const data = orderSchema.parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const created = await client.query(
      `INSERT INTO orden_trabajo
         (codigo_ot, id_cliente, id_vendedor, id_operario_asignado, linea_produccion, estado, fecha_compromiso, material_cliente)
       VALUES ($1, $2, $3, $4, $5, 'INGRESADA', $6, $7) RETURNING *`,
      [data.codigo_ot, data.id_cliente, user.id_usuario, data.id_operario_asignado, data.linea_produccion, data.fecha_compromiso, data.material_cliente]
    );
    await client.query(
      'INSERT INTO item_orden (id_orden, descripcion, cantidad, precio_unitario) VALUES ($1, $2, $3, $4)',
      [created.rows[0].id_orden, data.descripcion, data.cantidad, data.precio_unitario]
    );
    await client.query('COMMIT');
    res.status(201).json({ data: created.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

app.patch('/api/v1/ordenes/:id/estado', authenticate, allowRoles('OPERARIO', 'ENCARGADA'), asyncRoute(async (req, res) => {
  const user = requireUser(req);
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const { estado, consumo } = statusSchema.parse(req.body);
  const client = await pool.connect();
  let order: Record<string, unknown>;
  let stock: { stock_actual: string; stock_minimo: string } | undefined;
  let previousState: Record<string, unknown>;
  let materialsDeducted = false;
  let materialClient = false;
  try {
    await client.query('BEGIN');
    const selected = await client.query('SELECT * FROM orden_trabajo WHERE id_orden = $1 FOR UPDATE', [id]);
    if (!selected.rowCount) throw new HttpError(404, 'Orden no encontrada');
    previousState = selected.rows[0];
    if (user.rol === 'OPERARIO' && previousState.id_operario_asignado !== user.id_usuario) {
      throw new HttpError(403, 'No puede modificar una orden asignada a otro operario');
    }

    materialClient = Boolean(previousState.material_cliente);
    materialsDeducted = Boolean(consumo && !materialClient);
    if (materialsDeducted && consumo) {
      const material = await client.query(
        'SELECT id_insumo, stock_actual, stock_minimo FROM insumo WHERE id_insumo = $1 FOR UPDATE',
        [consumo.id_insumo]
      );
      if (!material.rowCount) throw new HttpError(404, 'Insumo no encontrado');
      const deduction = await client.query(
        `UPDATE insumo SET stock_actual = stock_actual - $1
         WHERE id_insumo = $2 AND stock_actual >= $1
         RETURNING stock_actual, stock_minimo`,
        [consumo.cantidad, consumo.id_insumo]
      );
      if (!deduction.rowCount) throw new HttpError(409, 'Stock insuficiente para registrar el consumo');
      stock = deduction.rows[0];
      await client.query(
        'INSERT INTO consumo_insumo (id_orden, id_insumo, cantidad, id_operario) VALUES ($1, $2, $3, $4)',
        [id, consumo.id_insumo, consumo.cantidad, user.id_usuario]
      );
    }
    const updated = await client.query(
      'UPDATE orden_trabajo SET estado = $1 WHERE id_orden = $2 RETURNING *',
      [estado, id]
    );
    order = updated.rows[0];
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: unknown) => {
      console.error('Failed to roll back order update', rollbackError);
    });
    throw error;
  } finally {
    client.release();
  }
  await appendAuditEvent({
    event_type: 'ORDEN_ESTADO_ACTUALIZADO',
    actor: { rut: user.rut, nombre: user.nombre, rol: user.rol, ip_address: req.ip || 'unknown' },
    entity: { collection: 'orden_trabajo', relational_id: id, codigo_ot: String(order.codigo_ot) },
    changes: {
      previous_state: { estado: previousState.estado },
      new_state: { estado, consumo: materialsDeducted ? consumo : undefined }
    },
    context: { linea_trabajo: String(order.linea_produccion), materials_deducted: materialsDeducted }
  });
  res.json({
    data: order,
    alerta_quiebre: stock ? Number(stock.stock_actual) <= Number(stock.stock_minimo) : false,
    mensaje: consumo && materialClient ? 'Material del cliente: no se descontó stock' : undefined
  });
}));

app.delete('/api/v1/ordenes/:id', authenticate, asyncRoute(async (req, res) => {
  const user = requireUser(req);
  if (user.rol === 'OPERARIO') throw new HttpError(403, 'Operarios no pueden eliminar órdenes');
  if (user.rol !== 'ENCARGADA' && user.rol !== 'ADMIN_OPERATIVO' && user.rol !== 'ADMIN_TI') {
    throw new HttpError(403, 'No tiene permisos para eliminar órdenes');
  }
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const result = await pool.query('DELETE FROM orden_trabajo WHERE id_orden = $1 RETURNING id_orden', [id]);
  if (!result.rowCount) throw new HttpError(404, 'Orden no encontrada');
  res.status(204).end();
}));

app.get('/api/v1/insumos', authenticate, asyncRoute(async (req, res) => {
  const user = requireUser(req);
  const result = await pool.query(
    `SELECT i.id_insumo, i.codigo_sku, i.nombre, i.stock_actual, i.stock_minimo,
            i.unidad_medida, i.costo_unitario, c.nombre AS categoria
     FROM insumo i JOIN categoria_insumo c USING (id_categoria) ORDER BY i.nombre`
  );
  const data = user.rol === 'OPERARIO' || user.rol === 'VENDEDOR'
    ? result.rows.map(({ costo_unitario: _hidden, ...visible }) => visible)
    : result.rows;
  res.json({ data });
}));

app.post('/api/v1/insumos/ajuste', authenticate, allowRoles('ENCARGADA'), asyncRoute(async (req, res) => {
  const user = requireUser(req);
  const data = adjustmentSchema.parse(req.body);
  const adjusted = await pool.query(
    `UPDATE insumo SET stock_actual = stock_actual + $1
     WHERE id_insumo = $2 AND stock_actual + $1 >= 0
     RETURNING id_insumo, codigo_sku, nombre, stock_actual, stock_minimo`,
    [data.cantidad, data.id_insumo]
  );
  if (!adjusted.rowCount) throw new HttpError(409, 'Insumo no encontrado o el ajuste dejaría stock negativo');
  res.json({
    data: adjusted.rows[0],
    alerta_quiebre: Number(adjusted.rows[0].stock_actual) <= Number(adjusted.rows[0].stock_minimo),
    actor: user.rut
  });
}));

const adminReadRoles: Role[] = ['ADMIN_TI', 'ADMIN_OPERATIVO'];
app.get('/api/v1/usuarios', authenticate, allowRoles(...adminReadRoles), asyncRoute(async (_req, res) => {
  const result = await pool.query(
    'SELECT id_usuario, rut, nombre, email, rol, activo, failed_attempts, locked_until FROM usuario ORDER BY nombre'
  );
  res.json({ data: result.rows });
}));

app.get('/api/v1/auditoria/logs', authenticate, allowRoles(...adminReadRoles), asyncRoute(async (req, res) => {
  const limit = z.coerce.number().int().min(1).max(200).default(50).parse(req.query.limit);
  const logs = await AuditLog.find().sort({ timestamp: -1 }).limit(limit).lean();
  res.json({ data: logs });
}));

const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Solicitud inválida', details: error.issues });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
    res.status(409).json({ error: 'El registro ya existe' });
    return;
  }
  console.error('Unhandled API error', error);
  res.status(500).json({ error: 'Error interno del servidor' });
};

app.use(errorHandler);
