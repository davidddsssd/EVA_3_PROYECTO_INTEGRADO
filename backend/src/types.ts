import type { Request } from 'express';

export const roles = ['OPERARIO', 'ENCARGADA', 'VENDEDOR', 'ADMIN_OPERATIVO', 'ADMIN_TI'] as const;
export type Role = (typeof roles)[number];

export interface AuthUser {
  id_usuario: number;
  rut: string;
  nombre: string;
  email: string;
  rol: Role;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}
