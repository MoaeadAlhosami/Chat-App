import { Request, Response, NextFunction } from 'express';
import { verifyAccess } from '../utils/jwt';

export type AuthRequest = Request & { user?: { id: string; username: string } };

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return res.status(401).json({ error: 'unauthorized' });
  try {
    const payload = verifyAccess(token);
    if (payload.type !== 'access') return res.status(401).json({ error: 'unauthorized' });
    req.user = { id: payload.sub, username: payload.username };
    return next();
  } catch {
    return res.status(401).json({ error: 'unauthorized' });
  }
}



