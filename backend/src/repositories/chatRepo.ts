import { redis } from '../config/redis';
import type { Message } from '../domain/message';

function convKey(a: string, b: string) {
  const [x, y] = [a, b].sort();
  return `conv:${x}:${y}`;
}

function msgKey(id: string) {
  return `msg:${id}`;
}

export async function getOrCreateConversationId(a: string, b: string): Promise<string> {
  return convKey(a, b);
}

export async function listMessages(convId: string, limit = 50): Promise<Message[]> {
  const ids = await redis.zrange<string[]>(convId, -limit, -1);
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const messages = await Promise.all(ids.map((id) => redis.hgetall<Message>(msgKey(id))));
  return messages
    .filter((m): m is Message => !!m && Object.keys(m).length > 0)
    .map((m: any) => {
      if (typeof m.attachments === 'string') {
        try { m.attachments = JSON.parse(m.attachments); } catch { m.attachments = []; }
      }
      return m;
    })
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveMessage(message: Message): Promise<void> {
  const record: any = { ...message };
  if (record.attachments == null) {
    delete record.attachments;
  } else if (Array.isArray(record.attachments)) {
    record.attachments = JSON.stringify(record.attachments);
  }
  // Remove null/undefined fields to avoid HSET null error (e.g., text when sending only attachments)
  Object.keys(record).forEach((k) => {
    if (record[k] == null) delete record[k];
  });
  await redis.hset(msgKey(message.id), record as any);
  await redis.zadd(message.convId, { score: message.createdAt, member: message.id });
}

export async function markDelivered(messageId: string, ts: number): Promise<void> {
  await redis.hset(msgKey(messageId), { deliveredAt: ts } as any);
}

export async function markSeen(messageId: string, ts: number): Promise<void> {
  await redis.hset(msgKey(messageId), { seenAt: ts } as any);
}

export async function getMessageById(messageId: string): Promise<Message | null> {
  const data = await redis.hgetall<Message>(msgKey(messageId));
  return (data && Object.keys(data).length > 0 ? (data as any) : null);
}

export async function softDeleteMessage(messageId: string, who: 'from' | 'to', ts: number, deletedBy: string): Promise<void> {
  const field = who === 'from' ? 'deletedForFrom' : 'deletedForTo';
  await redis.hset(msgKey(messageId), { [field]: ts, deletedBy } as any);
}

export async function editMessageText(messageId: string, newText: string, ts: number): Promise<void> {
  await redis.hset(msgKey(messageId), { text: newText, editedAt: ts } as any);
}

export async function deleteConversation(convId: string): Promise<{ deleted: number }> {
  const ids = await redis.zrange<string[]>(convId, 0, -1);
  let count = 0;
  if (Array.isArray(ids)) {
    for (const id of ids) {
      await redis.del(msgKey(id));
      count++;
    }
  }
  await redis.del(convId);
  return { deleted: count };
}

export async function listUserConversations(userId: string): Promise<string[]> {
  // Small-scale: scan keys conv:* and filter
  const keys = (await (redis as any).keys?.('conv:*')) as string[] | undefined;
  const convs: string[] = [];
  for (const k of keys || []) {
    const parts = k.split(':');
    const a = parts[1];
    const b = parts[2];
    if (a === userId || b === userId) convs.push(k);
  }
  return convs;
}

export async function getLastMessage(convId: string): Promise<Message | null> {
  const arr = await redis.zrange<string[]>(convId, -1, -1);
  const id = Array.isArray(arr) ? arr[0] : (arr as any);
  if (!id) return null;
  const m = await redis.hgetall<Message>(`msg:${id}`);
  return (m && (m as any).id ? (m as any) : null);
}

export async function getUnreadCount(convId: string, userId: string): Promise<number> {
  const lastRead = Number((await redis.get(`lastRead:${convId}:${userId}`)) || 0);
  // Read tail to keep light; adjust window as needed
  const tailIds = await redis.zrange<string[]>(convId, -500, -1);
  if (!Array.isArray(tailIds) || tailIds.length === 0) return 0;
  let count = 0;
  for (const id of tailIds) {
    const m = await redis.hgetall<Message>(`msg:${id}`);
    if (!m || !(m as any).id) continue;
    const to = (m as any).to as string;
    const createdAt = Number((m as any).createdAt || 0);
    if (to === userId && createdAt > lastRead) count++;
  }
  return count;
}

export async function setLastRead(convId: string, userId: string, ts: number): Promise<void> {
  const key = `lastRead:${convId}:${userId}`;
  const cur = Number((await redis.get(key)) || 0);
  if (ts > cur) {
    await redis.set(key, String(ts));
  }
}


