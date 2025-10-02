import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getSocket } from '../../utils/socket';
import { http } from '../../config/http';
import { API } from '../../config/endpoints';
import { outboxAdd, outboxRemove, outboxList } from './outbox';

export type ChatMessage = {
  id: string;
  convId: string;
  from: string;
  to: string;
  text?: string;
  enc?: { v: number; alg: 'AES-GCM'; iv: string; ct: string; aad?: string };
  attachments?: Array<{ url: string; mime: string; name?: string; size?: number } | { encUrl: string; mime: string; name?: string; size?: number; iv: string; keyWrap: string }>;
  replyToId?: string;
  createdAt: number;
  deliveredAt?: number;
  seenAt?: number;
  deletedForFrom?: number;
  deletedForTo?: number;
  deletedBy?: string;
  editedAt?: number;
  pending?: boolean;
};

export function buildConversationId(a: string, b: string): string {
  const [x, y] = [a, b].sort();
  return `conv:${x}:${y}`;
}

export function useMessagesQuery(conversationId: string | null) {
  return useQuery({
    queryKey: ['messages', conversationId],
    queryFn: async () => {
      const { data } = await http.get<{ messages: ChatMessage[] }>(API.messages.list(conversationId as string));
      return data.messages;
    },
    enabled: !!conversationId
  });
}

export function useSendMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { toUserId: string; text?: string; attachments?: ChatMessage['attachments']; clientId?: string; createdAt?: number; replyToId?: string }) => {
      const { data } = await http.post<{ message: ChatMessage }>(API.messages.send(''), payload);
      return data.message;
    },
    onMutate: async (payload) => {
      const meId = localStorage.getItem('me_id') || '';
      const convId = buildConversationId(meId, payload.toUserId);
      const tempId = payload.clientId || ((crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${Date.now()}`);
      const now = payload.createdAt || Date.now();
      const optimistic: ChatMessage = {
        id: tempId,
        convId,
        from: meId,
        to: payload.toUserId,
        text: (payload as any).text,
        enc: (payload as any).enc,
        attachments: (payload as any).attachments as any,
        createdAt: now,
        replyToId: payload.replyToId,
        pending: true
      };
      await qc.cancelQueries({ queryKey: ['messages', convId] });
      const previous = qc.getQueryData<ChatMessage[]>(['messages', convId]);
      qc.setQueryData<ChatMessage[]>(['messages', convId], (old) => ([...(old || []), optimistic]));
      // سجل في outbox لإعادة الإرسال لاحقاً عند عودة الشبكة
      outboxAdd({ tempId, convId, toUserId: payload.toUserId, text: (payload as any).text || '', attachments: (payload as any).attachments as any, createdAt: now });
      return { convId, tempId, previous } as const;
    },
    onError: (_err, _payload, ctx) => {
      if (!ctx) return;
      // لا نتراجع بصرياً؛ نترك الرسائل كـ pending مع حفظها في outbox
    },
    onSuccess: (msg, _payload, ctx) => {
      if (!ctx) return;
      qc.setQueryData<ChatMessage[]>(['messages', ctx.convId], (old) => {
        const arr = old ? [...old] : [];
        const idx = arr.findIndex((m) => m.id === ctx.tempId);
        if (idx >= 0) {
          const prev = arr[idx];
          arr[idx] = {
            ...prev,
            ...msg,
            // حافظ على الإشارات إن كانت وصلت قبل رد الإرسال
            deliveredAt: prev?.deliveredAt ?? (msg as any).deliveredAt,
            seenAt: prev?.seenAt ?? (msg as any).seenAt,
            pending: false
          } as ChatMessage;
        }
        else if (!arr.find((m) => m.id === msg.id)) arr.push(msg);
        return arr;
      });
      outboxRemove(ctx.tempId);
    },
    // لا نقوم بإعادة الجلب عند الإنهاء لتجنب وميض الحالة (سنعتمد على سوكيت وتحديث الكاش)
  });
}

export function useReceipts() {
  const qc = useQueryClient();
  return {
    delivered: async (messageId: string, convId: string) => {
      await http.post(API.messages.delivered, { messageId });
      qc.setQueryData<ChatMessage[]>(['messages', convId], (old) => {
        const arr = old ? [...old] : [];
        const idx = arr.findIndex((m) => m.id === messageId);
        if (idx >= 0) arr[idx] = { ...arr[idx], deliveredAt: Date.now() };
        return arr;
      });
    },
    seen: async (messageId: string, convId: string) => {
      await http.post(API.messages.seen, { messageId });
      qc.setQueryData<ChatMessage[]>(['messages', convId], (old) => {
        const arr = old ? [...old] : [];
        const idx = arr.findIndex((m) => m.id === messageId);
        if (idx >= 0) arr[idx] = { ...arr[idx], seenAt: Date.now() };
        return arr;
      });
    }
  };
}

export function useDeleteMessages() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { convId: string; messageIds: string[]; scope: 'me' | 'both' }) => {
      await http.post(API.messages.delete, { messageIds: payload.messageIds, scope: payload.scope });
      return payload;
    },
    onSuccess: (payload) => {
      qc.setQueryData<ChatMessage[]>(['messages', payload.convId], (old) => {
        const meId = localStorage.getItem('me_id') || '';
        const arr = old ? [...old] : [];
        const now = Date.now();
        return arr.map(m => {
          if (!payload.messageIds.includes(m.id)) return m;
          if (payload.scope === 'both') {
            return { ...m, deletedForFrom: now, deletedForTo: now } as ChatMessage;
          }
          return { ...m, ...(meId === m.from ? { deletedForFrom: now } : { deletedForTo: now }) } as ChatMessage;
        });
      });
    }
  });
}

export function useEditMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { convId: string; messageId: string; text: string }) => {
      await http.post(API.messages.edit, { messageId: payload.messageId, text: payload.text });
      return payload;
    },
    onSuccess: (payload) => {
      qc.setQueryData<ChatMessage[]>(['messages', payload.convId], (old) => {
        const arr = old ? [...old] : [];
        const idx = arr.findIndex(m => m.id === payload.messageId);
        if (idx >= 0) arr[idx] = { ...arr[idx], text: payload.text, editedAt: Date.now() } as ChatMessage;
        return arr;
      });
    }
  });
}

export function useSubscribeNewMessages(conversationId: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!conversationId) return;
    const s = getSocket();
    const handler = (p: { message: ChatMessage }) => {
      // Update active conversation messages if applicable
      if (p.message.convId === conversationId) {
        qc.setQueryData<ChatMessage[]>(['messages', conversationId], (old) => {
          const arr = old ? [...old] : [];
          if (!arr.find((m) => m.id === p.message.id)) arr.push(p.message);
          return arr;
        });
      }
      // Also update conversations list immediately (optimistic unread/last)
      const meId = localStorage.getItem('me_id') || '';
      qc.setQueryData<any[]>(['conversations'], (old) => {
        const list = old ? [...old] : [] as any[];
        const idx = list.findIndex((c) => c.convId === p.message.convId);
        if (idx >= 0) {
          const c = { ...list[idx] };
          c.last = p.message;
          // Only increment unread if message is for me AND I'm not in this conversation
          if (p.message.to === meId && p.message.convId !== conversationId) {
            c.unread = (c.unread || 0) + 1;
          }
          // If I'm currently in this conversation, reset unread count
          if (p.message.convId === conversationId) {
            c.unread = 0;
          }
          list[idx] = c;
        } else {
          // New conversation
          const unreadCount = (p.message.to === meId && p.message.convId !== conversationId) ? 1 : 0;
          list.push({ convId: p.message.convId, last: p.message, unread: unreadCount });
        }
        return list.sort((a, b) => (b.last?.createdAt || 0) - (a.last?.createdAt || 0));
      });
      
      // Force refresh conversations list to ensure consistency
      qc.invalidateQueries({ queryKey: ['conversations'] });
    };
    const typing = (p: { convId: string; userId: string }) => {
      const meId = localStorage.getItem('me_id') || '';
      if (p.convId === conversationId && p.userId !== meId) {
        const bar = document.getElementById('typing-indicator');
        if (bar) {
          bar.textContent = 'Typing...';
          bar.style.opacity = '1';
          // Clear any existing timeout
          if ((window as any).__typingTimeout) {
            clearTimeout((window as any).__typingTimeout);
          }
          // Set new timeout
          (window as any).__typingTimeout = setTimeout(() => {
            if (bar.textContent === 'Typing...') {
              bar.textContent = '';
              bar.style.opacity = '0.7';
            }
          }, 2000);
        }
      }
    };
    const convDeleted = (p: { convId: string }) => {
      if (p.convId === conversationId) {
        qc.setQueryData(['messages', conversationId], []);
      }
    };
    const onDeleted = (p: { messageId: string; convId: string; deletedForFrom?: number; deletedForTo?: number }) => {
      if (p.convId !== conversationId) return;
      qc.setQueryData<ChatMessage[]>(['messages', conversationId], (old) => {
        const meId = localStorage.getItem('me_id') || '';
        const arr = old ? [...old] : [];
        const idx = arr.findIndex(m => m.id === p.messageId);
        if (idx >= 0) {
          const m = { ...arr[idx] } as ChatMessage;
          // If server indicates deletion for both, set both flags; otherwise set per side
          if (p.deletedForFrom && p.deletedForTo) {
            m.deletedForFrom = p.deletedForFrom;
            m.deletedForTo = p.deletedForTo;
          } else {
            if (meId === m.from && p.deletedForFrom) m.deletedForFrom = p.deletedForFrom;
            if (meId === m.to && p.deletedForTo) m.deletedForTo = p.deletedForTo;
          }
          if ((p as any).deletedBy) m.deletedBy = (p as any).deletedBy;
          arr[idx] = m;
        }
        return arr;
      });
    };
    const onEdited = (p: { messageId: string; convId: string; text: string; editedAt: number }) => {
      if (p.convId !== conversationId) return;
      qc.setQueryData<ChatMessage[]>(['messages', conversationId], (old) => {
        const arr = old ? [...old] : [];
        const idx = arr.findIndex(m => m.id === p.messageId);
        if (idx >= 0) arr[idx] = { ...arr[idx], text: p.text, editedAt: p.editedAt } as ChatMessage;
        return arr;
      });
    };
    const delivered = (p: { messageId: string; deliveredAt: number }) => {
      qc.setQueryData<ChatMessage[]>(['messages', conversationId], (old) => {
        const arr = old ? [...old] : [];
        let idx = arr.findIndex((m) => m.id === p.messageId);
        if (idx === -1) {
          const meId = localStorage.getItem('me_id') || '';
          // Fallback: last outbound message without deliveredAt
          for (let i = arr.length - 1; i >= 0; i--) {
            const m = arr[i];
            if (m.from === meId && !m.deliveredAt) { idx = i; break; }
          }
        }
        if (idx >= 0) arr[idx] = { ...arr[idx], deliveredAt: p.deliveredAt };
        return arr;
      });
    };
    const seen = (p: { messageId: string; seenAt: number }) => {
      qc.setQueryData<ChatMessage[]>(['messages', conversationId], (old) => {
        const arr = old ? [...old] : [];
        const idx = arr.findIndex((m) => m.id === p.messageId);
        if (idx >= 0) arr[idx] = { ...arr[idx], seenAt: p.seenAt };
        return arr;
      });
      // Optional: no change to unread here (applies to sender)
    };
    s.on('message:new', handler);
    s.on('presence:typing', typing);
    s.on('message:delivered', delivered);
    s.on('message:seen', seen);
    s.on('conversation:deleted', convDeleted);
    s.on('message:deleted', onDeleted);
    s.on('message:edited', onEdited);
    return () => {
      s.off('message:new', handler);
      s.off('presence:typing', typing);
      s.off('message:delivered', delivered);
      s.off('message:seen', seen);
      s.off('conversation:deleted', convDeleted);
      s.off('message:deleted', onDeleted);
      s.off('message:edited', onEdited);
    };
  }, [conversationId, qc]);
}

// إعادة إرسال outbox عند عودة الاتصال
export function useOutboxResender() {
  useEffect(() => {
    async function tryFlush() {
      const items = outboxList();
      // أعد الإرسال بالترتيب حسب createdAt لضمان الحفاظ على التسلسل
      for (const it of items.sort((a,b)=> a.createdAt - b.createdAt)) {
        try {
          await http.post(API.messages.send(''), { toUserId: it.toUserId, text: it.text || undefined, attachments: it.attachments, clientId: it.tempId, createdAt: it.createdAt });
          outboxRemove(it.tempId);
        } catch {
          // stop on first failure to avoid loops
          break;
        }
      }
    }
    window.addEventListener('online', tryFlush);
    const id = window.setInterval(tryFlush, 5000);
    tryFlush();
    return () => {
      window.removeEventListener('online', tryFlush);
      window.clearInterval(id);
    };
  }, []);
}


