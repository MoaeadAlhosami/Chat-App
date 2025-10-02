import { Server as IOServer, Namespace } from 'socket.io';
import { verifyAccess } from '../utils/jwt';
import { addOnline, removeOnline } from '../repositories/presenceRepo';
import { updateLastSeen } from '../repositories/userRepo';
import type { Message } from '../domain/message';
import { attachTypingNamespace } from './typing';
import { markDelivered } from '../repositories/chatRepo';

let nspRef: Namespace | null = null;

export function initSocket(io: IOServer) {
  const nsp = io.of('/chat');
  nspRef = nsp;
  attachTypingNamespace(nsp);
  nsp.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) return next(new Error('unauthorized'));
      const payload = verifyAccess(token);
      if (payload.type !== 'access') return next(new Error('unauthorized'));
      (socket.data as any).userId = payload.sub;
      (socket.data as any).username = payload.username;
      return next();
    } catch {
      return next(new Error('unauthorized'));
    }
  });

  nsp.on('connection', async (socket) => {
    const userId = (socket.data as any).userId as string;
    await addOnline(userId);
    
    // Broadcast to all clients that this user is online
    nsp.emit('presence:online', { userId });
    
    // Send current user their own connection confirmation
    socket.emit('presence:connected', { userId });

    // lightweight typing relay: authenticated socket emits presence:typing
    socket.on('presence:typing', (p: { convId: string }) => {
      try {
        const convId = p?.convId;
        if (!convId) return;
        nsp.emit('presence:typing', { convId, userId });
      } catch {}
    });

    socket.on('disconnect', async () => {
      await removeOnline(userId);
      await updateLastSeen(userId);
      nsp.emit('presence:offline', { userId });
    });
  });
}

export async function emitMessageNew(recipients: string[], message: Message) {
  const nsp = nspRef;
  if (!nsp) return;
  for (const [, socket] of nsp.sockets) {
    const uid = (socket.data as any).userId;
    if (recipients.includes(uid)) {
      socket.emit('message:new', { message });
      // Also notify sender delivery if both online
      const senderId = message.from;
      for (const [, s2] of nsp.sockets) {
        const sid = (s2.data as any).userId;
        if (sid === senderId) {
          s2.emit('message:delivered', { messageId: message.id, deliveredAt: Date.now() });
        }
      }
      // Persist deliveredAt for durability
      await markDelivered(message.id, Date.now());
    }
  }
}

export function emitMessageSeen(toUserId: string, payload: { messageId: string; seenAt: number }) {
  const nsp = nspRef;
  if (!nsp) return;
  for (const [, socket] of nsp.sockets) {
    const uid = (socket.data as any).userId;
    if (uid === toUserId) {
      socket.emit('message:seen', payload);
    }
  }
}

export function emitConversationDeleted(convId: string, userIds: string[]) {
  const nsp = nspRef;
  if (!nsp) return;
  for (const [, socket] of nsp.sockets) {
    const uid = (socket.data as any).userId;
    if (userIds.includes(uid)) {
      socket.emit('conversation:deleted', { convId });
    }
  }
}

export function emitMessageDeleted(toUserIds: string[], payload: { messageId: string; convId: string; deletedForFrom?: number; deletedForTo?: number; deletedBy?: string }) {
  const nsp = nspRef;
  if (!nsp) return;
  for (const [, socket] of nsp.sockets) {
    const uid = (socket.data as any).userId;
    if (toUserIds.includes(uid)) {
      socket.emit('message:deleted', payload);
    }
  }
}

export function emitMessageEdited(toUserIds: string[], payload: { messageId: string; convId: string; text: string; editedAt: number }) {
  const nsp = nspRef;
  if (!nsp) return;
  for (const [, socket] of nsp.sockets) {
    const uid = (socket.data as any).userId;
    if (toUserIds.includes(uid)) {
      socket.emit('message:edited', payload);
    }
  }
}
