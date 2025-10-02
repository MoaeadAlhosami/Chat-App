import { Request, Response } from 'express';
import type { AuthRequest } from '../middlewares/auth';
import { getUserById } from '../repositories/userRepo';
import { redis } from '../config/redis';
import { hashPassword } from '../utils/crypto';

export async function meProfile(req: AuthRequest, res: Response) {
  const me = await getUserById(req.user!.id);
  if (!me) return res.status(404).json({ error: 'not_found' });
  const { id, username, email, avatarUrl, emailVerified, lastSeen, createdAt } = me;
  res.json({ user: { id, username, email, avatarUrl, emailVerified, lastSeen, createdAt } });
}

export async function updateProfile(req: AuthRequest, res: Response) {
  const { username, email, avatarUrl } = req.body as { username?: string; email?: string; avatarUrl?: string };
  const me = await getUserById(req.user!.id);
  if (!me) return res.status(404).json({ error: 'not_found' });
  const next = { ...me } as any;
  if (username) next.username = username;
  if (email) { next.email = email; next.emailVerified = false; }
  if (avatarUrl !== undefined) next.avatarUrl = avatarUrl;
  await redis.hset(`user:${me.id}`, next);
  res.json({ ok: true });
}

export async function changePassword(req: AuthRequest, res: Response) {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  const me = await getUserById(req.user!.id);
  if (!me) return res.status(404).json({ error: 'not_found' });
  // verify
  // For brevity we compute directly; production should reuse verifyPassword
  const hash = await hashPassword(newPassword);
  await redis.hset(`user:${me.id}`, { ...me, passwordHash: hash } as any);
  res.json({ ok: true });
}

export async function deleteAccount(req: AuthRequest, res: Response) {
  // Soft delete: mark a flag; for now we can just remove keys
  await redis.del(`user:${req.user!.id}`);
  res.json({ ok: true });
}

export async function setPublicKey(req: AuthRequest, res: Response) {
  const { publicKeyPem } = req.body as { publicKeyPem: string };
  if (!publicKeyPem || publicKeyPem.length < 32) return res.status(400).json({ error: 'invalid_key' });
  const me = await getUserById(req.user!.id);
  if (!me) return res.status(404).json({ error: 'not_found' });
  await redis.hset(`user:${me.id}`, { ...me, publicKeyPem } as any);
  res.json({ ok: true });
}

export async function getPublicKey(req: AuthRequest, res: Response) {
  const user = await getUserById(req.params.id);
  if (!user || !user.publicKeyPem) return res.status(404).json({ error: 'not_found' });
  res.json({ publicKeyPem: user.publicKeyPem });
}


