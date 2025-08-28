import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export type JwtPayload = { sub: string; username: string; jti?: string; type: 'access' | 'refresh' };

export function signAccess(userId: string, username: string) {
  const payload: JwtPayload = { sub: userId, username, type: 'access' };
  return jwt.sign(payload, env.jwtAccessSecret, { expiresIn: '15m' });
}

export function signRefresh(userId: string, username: string, jti: string) {
  const payload: JwtPayload = { sub: userId, username, jti, type: 'refresh' };
  return jwt.sign(payload, env.jwtRefreshSecret, { expiresIn: '7d' });
}

export function verifyAccess(token: string): JwtPayload {
  return jwt.verify(token, env.jwtAccessSecret) as JwtPayload;
}

export function verifyRefresh(token: string): JwtPayload {
  return jwt.verify(token, env.jwtRefreshSecret) as JwtPayload;
}
