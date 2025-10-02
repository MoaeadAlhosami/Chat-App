import { Request, Response } from 'express';
import { AuthService } from '../services/AuthService';
import { getUserById } from '../repositories/userRepo';
import { AuthRequest } from '../middlewares/auth';

export async function register(req: Request, res: Response) {
  const { username, password, email } = req.body as { username: string; password: string; email?: string };
  const result = await AuthService.register(username, password, email);
  return res.status(201).json(result);
}

export async function login(req: Request, res: Response) {
  const { username, password } = req.body as { username: string; password: string };
  const result = await AuthService.login(username, password);
  return res.json(result);
}

// OTP endpoints removed

export async function refresh(req: Request, res: Response) {
  const { refreshToken } = req.body as { refreshToken: string };
  const tokens = await AuthService.rotateRefresh(refreshToken);
  return res.json(tokens);
}

export async function me(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  const user = await getUserById(userId);
  if (!user) return res.status(404).json({ error: 'not_found' });
  return res.json({ user: { id: user.id, username: user.username, createdAt: user.createdAt, lastSeen: user.lastSeen } });
}

export async function logoutAll(req: AuthRequest, res: Response) {
  const userId = req.user!.id;
  await AuthService.logoutAll(userId);
  return res.json({ ok: true });
}
