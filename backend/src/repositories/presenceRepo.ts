import { redis } from '../config/redis';

const ONLINE_KEY = 'online';

export async function addOnline(userId: string): Promise<void> {
  await redis.sadd(ONLINE_KEY, userId);
}

export async function removeOnline(userId: string): Promise<void> {
  await redis.srem(ONLINE_KEY, userId);
}

export async function getOnlineUserIds(): Promise<string[]> {
  const res = await redis.smembers<string[]>(ONLINE_KEY);
  return (res as any) || [];
}



