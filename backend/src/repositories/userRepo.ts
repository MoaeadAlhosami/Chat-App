import { redis } from '../config/redis';
import { User } from '../domain/user';

function keyUser(id: string) { return `user:${id}`; }
function keyUsername(username: string) { return `username:${username}`; }

export async function getUserById(id: string): Promise<User | null> {
  const data = await redis.hgetall<User>(keyUser(id));
  return data as any || null;
}

export async function getUserByUsername(username: string): Promise<User | null> {
  const id = await redis.get<string>(keyUsername(username));
  if (!id) return null;
  return getUserById(id);
}

export async function createUser(user: User): Promise<void> {
  const exists = await redis.get(keyUsername(user.username));
  if (exists) throw Object.assign(new Error('username_taken'), { status: 409 });

  await redis.hset(keyUser(user.id), user as any);
  await redis.set(keyUsername(user.username), user.id);
}

export async function updateLastSeen(userId: string, lastSeen: number = Date.now()): Promise<void> {
  await redis.hset(keyUser(userId), { lastSeen } as any);
}

export async function listUsersMinimal(): Promise<Array<Pick<User, 'id' | 'username' | 'avatarUrl' | 'lastSeen'>>> {
  // Small-scale approach using KEYS. For large scale, maintain an index set.
  const keys = (await (redis as any).keys?.('user:*')) as string[] | undefined;
  const ids: string[] = (keys || []).map((k) => k.replace('user:', ''));
  const users: Array<Pick<User, 'id' | 'username' | 'avatarUrl' | 'lastSeen'>> = [];
  for (const id of ids) {
    const u = await redis.hgetall<User>(keyUser(id));
    if (u && (u as any).id) users.push({ id: (u as any).id, username: (u as any).username, avatarUrl: (u as any).avatarUrl, lastSeen: (u as any).lastSeen });
  }
  return users;
}

export async function deleteUserById(userId: string): Promise<boolean> {
  const u = await redis.hgetall<User>(keyUser(userId));
  if (!u || !(u as any).id) return false;
  const username = (u as any).username as string;
  await redis.del(keyUser(userId));
  if (username) await redis.del(keyUsername(username));
  await redis.del(`refresh:${userId}`);
  await (redis as any).srem?.('online', userId);
  return true;
}
