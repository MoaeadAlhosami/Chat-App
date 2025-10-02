import { randomUUID } from 'crypto';
import { getOrCreateConversationId, listMessages, saveMessage, markDelivered, markSeen, getMessageById, deleteConversation, softDeleteMessage, editMessageText, hideConversationForUser, hideAllMessagesForUser } from '../repositories/chatRepo';
import { emitConversationDeleted, emitMessageDeleted, emitMessageEdited } from '../sockets';
import { emitMessageSeen } from '../sockets';
import { emitMessageNew } from '../sockets';
import type { Message } from '../domain/message';

export class ChatService {
  static async startConversation(a: string, b: string): Promise<{ convId: string }> {
    const convId = await getOrCreateConversationId(a, b);
    return { convId };
  }

  static async list(convId: string, userId?: string): Promise<Message[]> {
    return listMessages(convId, 50, userId);
  }

  static async sendMessage({ from, to, text, enc, attachments, clientId, createdAt, replyToId }: { from: string; to: string; text?: string; enc?: Message['enc']; attachments?: any[]; clientId?: string; createdAt?: number; replyToId?: string }): Promise<Message> {
    const convId = await getOrCreateConversationId(from, to);
    const msg: Message = {
      id: clientId || randomUUID(),
      convId,
      from,
      to,
      text,
      enc,
      attachments,
      replyToId,
      createdAt: createdAt || Date.now(),
      // Considered delivered once accepted by server (for sender UX)
      deliveredAt: Date.now()
    };
    await saveMessage(msg);
    emitMessageNew([to], msg);
    return msg;
  }

  static async delivered(messageId: string) {
    const ts = Date.now();
    await markDelivered(messageId, ts);
    return { messageId, deliveredAt: ts };
  }

  static async seen(messageId: string) {
    const ts = Date.now();
    await markSeen(messageId, ts);
    const msg = await getMessageById(messageId);
    if (msg) {
      // Notify sender via socket so ✓✓ appears immediately
      emitMessageSeen(msg.from, { messageId, seenAt: ts });
    }
    return { messageId, seenAt: ts };
  }

  static async deleteConversationByUsers(a: string, b: string) {
    const convId = await getOrCreateConversationId(a, b);
    const res = await deleteConversation(convId);
    emitConversationDeleted(convId, [a, b]);
    return res;
  }

  static async hideConversation(currentUserId: string, otherUserId: string) {
    const convId = await getOrCreateConversationId(currentUserId, otherUserId);
    await hideConversationForUser(convId, currentUserId);
    return { ok: true };
  }

  static async deleteMessages(currentUserId: string, messageIds: string[], scope: 'me' | 'both') {
    const ts = Date.now();
    for (const id of messageIds) {
      const msg = await getMessageById(id);
      if (!msg) continue;
      const who: 'from' | 'to' = (currentUserId === msg.from) ? 'from' : (currentUserId === msg.to ? 'to' : 'from');
      await softDeleteMessage(id, who, ts, currentUserId);
      if (scope === 'both') {
        await softDeleteMessage(id, who === 'from' ? 'to' : 'from', ts, currentUserId);
      }
      // notify both participants
      emitMessageDeleted([msg.from, msg.to], {
        messageId: id,
        convId: msg.convId,
        deletedForFrom: who === 'from' ? ts : (scope === 'both' ? ts : undefined),
        deletedForTo: who === 'to' ? ts : (scope === 'both' ? ts : undefined),
        deletedBy: currentUserId
      });
    }
    return { ok: true, at: ts };
  }

  static async editMessage(currentUserId: string, messageId: string, text: string) {
    const msg = await getMessageById(messageId);
    if (!msg) throw new Error('not_found');
    if (msg.from !== currentUserId) throw new Error('forbidden');
    const ts = Date.now();
    await editMessageText(messageId, text, ts);
    emitMessageEdited([msg.from, msg.to], { messageId, convId: msg.convId, text, editedAt: ts });
    return { messageId, editedAt: ts, text };
  }

  static async hideConversation(a: string, b: string): Promise<{ ok: true }> {
    const convId = await getOrCreateConversationId(a, b);
    return hideConversationForUser(convId, a);
  }

  static async hideConversationMessages(a: string, b: string): Promise<{ ok: true }> {
    const convId = await getOrCreateConversationId(a, b);
    return hideAllMessagesForUser(convId, a);
  }

  static async unhideConversationMessages(a: string, b: string): Promise<{ ok: true }> {
    const convId = await getOrCreateConversationId(a, b);
    await unhideAllMessagesForUser(convId, a);
    return { ok: true };
  }
}


