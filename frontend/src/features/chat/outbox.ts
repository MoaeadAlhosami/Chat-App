export type OutboxItem = {
  tempId: string;
  convId: string;
  toUserId: string;
  text: string;
  createdAt: number;
  attachments?: Array<{ url: string; mime: string; name?: string; size?: number }>;
};

const KEY = 'chat_outbox_v1';

function readAll(): OutboxItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: OutboxItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function outboxAdd(item: OutboxItem) {
  const items = readAll();
  // منع التكرار: إذا كان آخر عنصر بنفس النص والوجهة والكونف في غضون 2 ثواني، لا نكرر
  const last = items[items.length - 1];
  if (!(last && last.toUserId === item.toUserId && last.convId === item.convId && last.text === item.text && Math.abs(last.createdAt - item.createdAt) < 2000)) {
    items.push(item);
  }
  writeAll(items);
}

export function outboxRemove(tempId: string) {
  const items = readAll().filter((i) => i.tempId !== tempId);
  writeAll(items);
}

export function outboxList(): OutboxItem[] {
  return readAll();
}

export function outboxClearConversation(convId: string) {
  writeAll(readAll().filter((i) => i.convId !== convId));
}

export function outboxClearByConversation(convId: string) {
  const items = readAll().filter((i) => i.convId !== convId);
  writeAll(items);
}


