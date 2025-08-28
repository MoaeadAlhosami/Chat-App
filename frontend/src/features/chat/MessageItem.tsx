import { List, Modal, Button, Tooltip, Dropdown } from 'antd';
import { useRef, useState, useMemo } from 'react';
import { useIntersectionObserver } from '../../utils/useIntersectionObserver';
import type { ChatMessage } from './api';
import { http } from '../../config/http';
import { baseURL } from '../../config/http';
import { API } from '../../config/endpoints';
import { useQueryClient } from '@tanstack/react-query';
import AudioPlayer from './AudioPlayer';

function formatTime(ts?: number) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString();
}

type Props = {
  m: ChatMessage;
  isOwn: boolean;
  currentUserId: string;
  convId: string;
  onSeen: (messageId: string, convId: string) => Promise<void>;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  highlightQuery?: string;
};

export default function MessageItem({ m, isOwn, convId, onSeen, selectionMode, selected, onToggleSelect, highlightQuery }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const qc = useQueryClient();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  
  // Get original message if this is a reply
  const originalMessage = useMemo(() => {
    if (!m.replyToId) return null;
    const allMessages = qc.getQueryData<ChatMessage[]>(['messages', convId]) || [];
    return allMessages.find(msg => msg.id === m.replyToId) || null;
  }, [m.replyToId, convId, qc]);

  // Function to scroll to original message
  const scrollToOriginalMessage = () => {
    if (!m.replyToId) return;
    const targetElement = document.querySelector(`[data-message-id="${m.replyToId}"]`) as HTMLElement;
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // Add highlight effect
      targetElement.style.backgroundColor = 'rgba(59, 130, 246, 0.2)';
      setTimeout(() => {
        targetElement.style.backgroundColor = '';
      }, 2000);
    }
  };

  const imageItems = useMemo(() => {
    const list = (m.attachments || []).filter(a => a.mime?.startsWith('image/'));
    return list.map(a => ({
      url: (a.url?.startsWith('http') ? a.url : (baseURL.replace(/\/$/, '') + a.url)),
      name: a.name || a.url?.split('/').pop() || 'image'
    }));
  }, [m.attachments]);

  useIntersectionObserver(ref, () => {
    if (!isOwn && !m.seenAt) {
      onSeen(m.id, convId).catch(() => {});
      // تحديث آخر قراءة للمحادثة عند مشاهدة الرسالة
      http.post(API.conversations.lastRead, { convId, ts: m.createdAt })
        .then(() => {
          // تحديث فوري لعداد غير المقروء في الكاش
          qc.setQueryData<any[]>(['conversations'], (old) => {
            const list = old ? [...old] : [] as any[];
            const idx = list.findIndex((c) => c.convId === convId);
            if (idx >= 0) list[idx] = { ...list[idx], unread: 0 };
            return list;
          });
          // إشعار ثانوي لمن يعتمد على الحدث
          window.dispatchEvent(new CustomEvent('conv-last-read', { detail: { convId } }));
        })
        .catch(() => {});
    }
  }, { root: null, threshold: 0.6 });

  const meId = localStorage.getItem('me_id') || '';
  const isDeletedForMe = (meId === m.from ? m.deletedForFrom : m.deletedForTo) ? true : false;

  const isDeletedBoth = !!(m.deletedForFrom && m.deletedForTo);
  const isMedia = !!(m.attachments && m.attachments.length);
  const menuItems = [
    ...(isDeletedBoth ? [] : [{ key: 'reply', label: 'Reply' }]),
    ...(!isDeletedBoth && isOwn && !isMedia ? [{ key: 'edit', label: 'Edit' }] : []),
    { key: 'copy', label: 'Copy', disabled: isDeletedBoth || !(m.text && m.text.length) },
    ...(isMedia ? [{ key: 'download', label: 'Download' as const }] : []),
    { type: 'divider' as const },
    { key: 'del-me', label: 'Delete for me' },
    { key: 'del-both', danger: true, label: 'Delete for both' }
  ];

  const onMenuClick = async ({ key }: { key: string }) => {
    if (key === 'reply') {
      if (isDeletedBoth) return;
      (window as any).dispatchEvent(new CustomEvent('reply-to', { detail: { message: m } }));
    } else if (key === 'edit' && isOwn) {
      if (isDeletedBoth) return;
      (window as any).dispatchEvent(new CustomEvent('edit-message', { detail: { message: m } }));
    } else if (key === 'copy') {
      if (isDeletedBoth) return;
      try { await navigator.clipboard.writeText(m.text || ''); } catch {}
    } else if (key === 'download') {
      try {
        const a = (m.attachments || [])[0];
        if (!a) return;
        const absoluteUrl = (a.url?.startsWith('http') ? a.url : (baseURL.replace(/\/$/, '') + a.url));
        const link = document.createElement('a');
        link.href = absoluteUrl;
        link.download = a.name || absoluteUrl.split('/').pop() || 'file';
        link.target = '_blank';
        link.click();
      } catch {}
    } else if (key === 'del-me') {
      (window as any).dispatchEvent(new CustomEvent('delete-messages', { detail: { ids: [m.id], scope: 'me' } }));
    } else if (key === 'del-both') {
      if (!confirm('Delete this message for both sides?')) return;
      (window as any).dispatchEvent(new CustomEvent('delete-messages', { detail: { ids: [m.id], scope: 'both' } }));
    }
  };

  const bubble = (
      <div ref={ref} data-message-id={m.id} className={`px-3 py-2 rounded-md inline-block w-fit max-w-[70%] overflow-hidden ${isOwn ? 'bg-primary/20' : 'bg-muted/20'}`}>
        {selectionMode ? (
          <label className="flex items-center gap-2 mb-1 select-none cursor-pointer">
            <input type="checkbox" checked={!!selected} onChange={() => onToggleSelect?.(m.id)} />
            <span className="text-xs opacity-70">Select</span>
          </label>
        ) : null}

        {isDeletedForMe ? (
          <div className="text-xs italic opacity-70">This message was deleted</div>
        ) : (
          <>
        {m.replyToId && originalMessage ? (
          <div 
            onClick={scrollToOriginalMessage}
            className="mb-1 pl-2 border-l-2 border-white/60 text-[12px] opacity-90 max-h-14 overflow-hidden cursor-pointer hover:opacity-100 hover:bg-white/10 rounded transition-all"
          >
            <div className="font-semibold mb-1">
              {originalMessage.from === (localStorage.getItem('me_id') || '') ? 'You' : 'Peer'}
            </div>
            <div className="whitespace-pre-wrap break-words text-ellipsis line-clamp-2">
              {originalMessage.text 
                ? (originalMessage.text.length > 60 ? originalMessage.text.substring(0, 60) + '...' : originalMessage.text)
                : (originalMessage.attachments?.[0]?.name || originalMessage.attachments?.[0]?.mime || 'Attachment')}
            </div>
          </div>
        ) : null}
        {m.text ? (
          <div className="text-sm whitespace-pre-wrap break-words break-all">
            {(() => {
              const q = (highlightQuery || '').trim();
              if (!q) return m.text as any;
              try {
                const parts = m.text!.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
                return parts.map((p, idx) => p.toLowerCase() === q.toLowerCase()
                  ? <mark key={idx} className="bg-yellow-300/60 text-current rounded px-0.5">{p}</mark>
                  : <span key={idx}>{p}</span>
                );
              } catch {
                return m.text as any;
              }
            })()}
          </div>
        ) : null}
        {m.attachments?.length ? (
          <div className="mt-1 flex flex-col gap-1">
            {m.attachments.map((a, idx) => {
              const absoluteUrl = (a.url?.startsWith('http') ? a.url : (baseURL.replace(/\/$/, '') + a.url));
              const fileName = a.name || a.url?.split('/').pop() || 'file';
              // const downloadUrl = `${baseURL.replace(/\/$/, '')}/download/${encodeURIComponent(a.url?.split('/').pop() || '')}?name=${encodeURIComponent(fileName)}`;

              return (
                <div key={idx} className="flex items-center gap-2">
                  {a.mime?.startsWith('image/') ? (
                    <img
                      src={absoluteUrl}
                      alt={fileName}
                      className="max-w-[220px] rounded cursor-zoom-in"
                      onClick={() => {
                        const i = imageItems.findIndex(it => it.url === absoluteUrl);
                        setPreviewIndex(i >= 0 ? i : 0);
                        setPreviewOpen(true);
                      }}
                    />
                  ) : a.mime?.startsWith('audio/') ? (
                    <AudioPlayer src={absoluteUrl} />
                  ) : a.mime?.startsWith('video/') ? (
                    <video src={absoluteUrl} controls className="max-w-[220px] rounded" />
                  ) : (
                    <a href={absoluteUrl} target="_blank" rel="noreferrer" className="text-xs underline">
                      {fileName}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
          </>
        )}
        <div className="text-[10px] opacity-70 flex items-center gap-1">
          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          {m.editedAt ? <span className="italic">(edited)</span> : null}
          {isOwn ? (
            <span>
              {m.seenAt ? (
                <Tooltip title={`Seen ${formatTime(m.seenAt)}`}><span>✓✓</span></Tooltip>
              ) : m.deliveredAt ? (
                <Tooltip title={`Delivered ${formatTime(m.deliveredAt)}`}><span>✓</span></Tooltip>
              ) : m.pending ? (
                <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : ''}
            </span>
          ) : null}
        </div>

        {imageItems.length > 0 ? (
          <Modal
            open={previewOpen}
            onCancel={() => setPreviewOpen(false)}
            footer={
              <div className="flex w-full items-center justify-between">
                <Button disabled={previewIndex <= 0} onClick={() => setPreviewIndex(i => Math.max(0, i - 1))}>Prev</Button>
                <div className="text-xs opacity-70">{previewIndex + 1} / {imageItems.length}</div>
                <div className="flex items-center gap-2">
                  <a href={imageItems[previewIndex]?.url} target="_blank" rel="noreferrer" className="text-xs underline">Open</a>
                  <a href={`${baseURL.replace(/\/$/, '')}/download/${encodeURIComponent(imageItems[previewIndex]?.url.split('/').pop() || '')}?name=${encodeURIComponent(imageItems[previewIndex]?.name || 'image')}`} className="text-xs underline">Download</a>
                  <Button disabled={previewIndex >= imageItems.length - 1} onClick={() => setPreviewIndex(i => Math.min(imageItems.length - 1, i + 1))}>Next</Button>
                </div>
              </div>
            }
            width={'80vw'}
            centered
          >
            <div className="w-full h-[70vh] flex items-center justify-center bg-black/5">
              <img src={imageItems[previewIndex]?.url} alt={imageItems[previewIndex]?.name} className="max-h-full max-w-full object-contain" />
            </div>
          </Modal>
        ) : null}
      </div>
  );

  return (
    <List.Item style={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start', width: '100%' }}>
      {isDeletedForMe
        ? bubble
        : (
          <Dropdown menu={{ items: menuItems as any, onClick: onMenuClick as any }} trigger={["contextMenu"]}>
            {bubble}
          </Dropdown>
        )}
    </List.Item>
  );
}


