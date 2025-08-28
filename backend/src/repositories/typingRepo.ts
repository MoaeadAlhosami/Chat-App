import { redis } from '../config/redis';

function key(convId: string, userId: string) {
  return `typing:${convId}:${userId}`;
}

export async function setTyping(convId: string, userId: string, ttlSeconds = 5): Promise<void> {
  // Store a short-lived flag for observability if needed
  await redis.set(key(convId, userId), '1', { ex: ttlSeconds });
}



