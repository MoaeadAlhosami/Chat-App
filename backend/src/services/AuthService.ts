import { randomUUID } from 'crypto';
import { createUser, getUserByUsername } from '../repositories/userRepo';
import { hashPassword, verifyPassword } from '../utils/crypto';
import { signAccess, signRefresh, verifyRefresh } from '../utils/jwt';
import type { User } from '../domain/user';
import type { Tokens } from '../domain/auth';
import { addRefreshToken, hasRefreshToken, removeRefreshToken, clearAllRefreshTokens } from '../repositories/refreshRepo';

export class AuthService {
  static async register(username: string, password: string, email?: string): Promise<{ user: User; tokens: Tokens }> {
    const existing = await getUserByUsername(username);
    if (existing) {
      throw Object.assign(new Error('username_taken'), { status: 409 });
    }
    const id = randomUUID();
    const passwordHash = await hashPassword(password);
    const now = Date.now();
    const user: User = { id, username, passwordHash, createdAt: now, lastSeen: now, email, emailVerified: false };
    await createUser(user);

    const accessToken = signAccess(user.id, user.username);
    const jti = randomUUID();
    const refreshToken = signRefresh(user.id, user.username, jti);
    await addRefreshToken(user.id, jti);
    return { user, tokens: { accessToken, refreshToken } };
  }

  static async login(username: string, password: string): Promise<{ user: User; tokens: Tokens }> {
    const user = await getUserByUsername(username);
    if (!user) throw Object.assign(new Error('invalid_credentials'), { status: 401 });
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) throw Object.assign(new Error('invalid_credentials'), { status: 401 });
    // Policy: allow login but report emailVerified flag; frontend may block flows if false

    const accessToken = signAccess(user.id, user.username);
    const jti = randomUUID();
    const refreshToken = signRefresh(user.id, user.username, jti);
    await addRefreshToken(user.id, jti);
    return { user, tokens: { accessToken, refreshToken } };
  }

  static async rotateRefresh(oldToken: string): Promise<Tokens> {
    const payload = verifyRefresh(oldToken);
    if (payload.type !== 'refresh' || !payload.jti) throw Object.assign(new Error('invalid_refresh'), { status: 401 });
    const valid = await hasRefreshToken(payload.sub, payload.jti);
    if (!valid) throw Object.assign(new Error('refresh_revoked'), { status: 401 });
    await removeRefreshToken(payload.sub, payload.jti);
    const accessToken = signAccess(payload.sub, payload.username);
    const newJti = randomUUID();
    const refreshToken = signRefresh(payload.sub, payload.username, newJti);
    await addRefreshToken(payload.sub, newJti);
    return { accessToken, refreshToken };
  }

  static async logoutAll(userId: string): Promise<void> {
    await clearAllRefreshTokens(userId);
  }
}
