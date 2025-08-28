import { redis } from '../config/redis';

function key(userId: string) {
  return `refresh:${userId}`;
}

export async function addRefreshToken(userId: string, jti: string): Promise<void> {
  await redis.sadd(key(userId), jti);
}

export async function hasRefreshToken(userId: string, jti: string): Promise<boolean> {
  const res = (await redis.sismember(key(userId), jti)) as unknown;
  if (typeof res === 'number') return res === 1;
  if (typeof res === 'boolean') return res;
  if (typeof res === 'string') return res === '1';
  return false;
}

export async function removeRefreshToken(userId: string, jti: string): Promise<void> {
  await redis.srem(key(userId), jti);
}

export async function clearAllRefreshTokens(userId: string): Promise<void> {
  await redis.del(key(userId));
}


