import { List, Tooltip, Dropdown, Image, message } from 'antd';
import { useRef, useMemo, useState } from 'react';
import { useIntersectionObserver } from '../../utils/useIntersectionObserver';
import type { ChatMessage } from './api';
import { http } from '../../config/http';
import { baseURL } from '../../config/http';
import { API } from '../../config/endpoints';
import { useQueryClient } from '@tanstack/react-query';
import AudioPlayer from './AudioPlayer';
import { fixCorruptedFilename, encodeFilename } from '../../utils/encoding';

function formatTime(ts?: number) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString();
}

type Props = {
  m: ChatMessage;
  isOwn: boolean;
  currentUserId: string;
  currentUsername?: string;
  peerUsername?: string;
  convId: string;
  onSeen: (messageId: string, convId: string) => Promise<void>;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  highlightQuery?: string;
};

export default function MessageItem({ m, isOwn, convId, onSeen, selectionMode, selected, onToggleSelect, highlightQuery, currentUserId, currentUsername, peerUsername }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const qc = useQueryClient();
  const [contextMenuTarget, setContextMenuTarget] = useState<'message' | 'image' | 'file' | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const [selectedFileIndex, setSelectedFileIndex] = useState<number | null>(null);
  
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

  const meId = currentUserId || (localStorage.getItem('me_id') || '');
  const isDeletedForMe = (meId === m.from ? m.deletedForFrom : m.deletedForTo) ? true : false;
  const deletedByLabel = m.deletedBy
    ? (m.deletedBy === meId ? (currentUsername || 'You') : (peerUsername || 'Peer'))
    : 'Someone';

  const isDeletedBoth = !!(m.deletedForFrom && m.deletedForTo);
  const isMedia = !!(m.attachments && m.attachments.length);
  const images = m.attachments?.filter(a => a.mime?.startsWith('image/')) || [];
  const files = m.attachments?.filter(a => !a.mime?.startsWith('image/') && !a.mime?.startsWith('video/') && !a.mime?.startsWith('audio/')) || [];
  const hasMultipleImages = images.length > 1;
  const hasMultipleFiles = files.length > 1;
  
  // Dynamic menu items based on context
  const menuItems = [
    ...(isDeletedBoth ? [] : [{ key: 'reply', label: 'Reply' }]),
    ...(!isDeletedBoth && isOwn && !isMedia ? [{ key: 'edit', label: 'Edit' }] : []),
    { key: 'copy', label: 'Copy', disabled: isDeletedBoth || !(m.text && m.text.length) },
    ...(images.length ? [
      // Show Download for single image or when clicking on specific image
      ...(contextMenuTarget === 'image' || (!hasMultipleImages && contextMenuTarget === 'message') ? [{ key: 'download', label: 'Download' }] : []),
      // Show Download All for multiple images
      ...(hasMultipleImages ? [{ key: 'download-all', label: 'Download All Images' }] : [])
    ] : []),
    // For files, allow single download
    ...(files.length ? [
      ...(contextMenuTarget === 'file' || (!hasMultipleFiles && contextMenuTarget === 'message') ? [{ key: 'download', label: 'Download' }] : [])
    ] : []),
    { type: 'divider' as const },
    { key: 'del-me', label: 'Delete for me' },
    { key: 'del-both', danger: true, label: 'Delete for both' }
  ];



  // Download helpers
  const downloadFromBackend = async (pathOrUrl: string, finalName: string): Promise<void> => {
    const fileOnly = (pathOrUrl.split('/').pop() || '').trim();
    const url = `${baseURL.replace(/\/$/, '')}${API.download.file(encodeURIComponent(fileOnly), encodeFilename(finalName))}`;
    const res = await fetch(url, { credentials: 'include' }).catch(() => null as any);
    if (!res || !res.ok) throw new Error('download failed');
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = finalName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  };

  // Open in new tab without forcing download. If the type is not previewable,
  // we render a lightweight HTML viewer with a manual download link.
  const openInViewer = async (pathOrUrl: string, fileName: string, mime?: string | null) => {
    try {
      const res = await fetch(pathOrUrl, { credentials: 'include' });
      if (!res.ok) throw new Error('fetch failed');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const w = window.open('', '_blank', 'noopener');
      if (!w) return; // popup blocked
      const isImage = (mime || '').startsWith('image/');
      const isVideo = (mime || '').startsWith('video/');
      const isAudio = (mime || '').startsWith('audio/');
      const isPdf = mime === 'application/pdf';
      const isText = (mime || '').startsWith('text/');
      const canEmbed = isImage || isVideo || isAudio || isPdf || isText;

      const body = canEmbed
        ? `<!doctype html><html><head><meta charset="utf-8"><title>${fileName}</title>
<style>html,body{height:100%;margin:0;background:#111;color:#eee} .wrap{height:100%;display:flex;align-items:center;justify-content:center} iframe, img, video{max-width:100%;max-height:100%;} .content{width:100%;height:100%;}</style>
</head><body>
${isImage ? `<div class="wrap"><img src="${objectUrl}" alt="${fileName}" /></div>` : ''}
${isVideo ? `<div class="wrap"><video class="content" controls src="${objectUrl}"></video></div>` : ''}
${isAudio ? `<div class="wrap"><audio controls src="${objectUrl}"></audio></div>` : ''}
${isPdf || isText ? `<iframe class="content" src="${objectUrl}"></iframe>` : ''}
</body></html>`
        : `<!doctype html><html><head><meta charset="utf-8"><title>${fileName}</title>
<style>html,body{height:100%;margin:0;background:#111;color:#eee;font-family:sans-serif} .center{height:100%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px}</style>
</head><body><div class="center">
<div>Preview is not available for this file type.</div>
<a href="${objectUrl}" download="${fileName}" style="color:#4ea1ff">Download ${fileName}</a>
</div></body></html>`;
      w.document.write(body);
      w.document.close();
    } catch {
      // Fallback: navigate directly (may download depending on browser)
      window.open(pathOrUrl, '_blank', 'noopener');
    }
  };

  // Download functions
  const downloadSingleImage = async (imageIndex: number) => {
    try {
      const image = images[imageIndex];
      if (!image) return;
      const fileName = fixCorruptedFilename(image.name || image.url?.split('/').pop() || 'image');
      await downloadFromBackend(image.url || '', fileName);
      message.success(`Downloading ${fileName}`);
    } catch (error) {
      console.error('Download error:', error);
      message.error('Failed to download image');
    }
  };

  const downloadSingleFile = async (fileIndex: number) => {
    try {
      const file = files[fileIndex];
      if (!file) return;
      const fileName = fixCorruptedFilename(file.name || file.url?.split('/').pop() || 'file');
      await downloadFromBackend(file.url || '', fileName);
      message.success(`Downloading ${fileName}`);
    } catch (error) {
      console.error('Download error:', error);
      message.error('Failed to download file');
    }
  };

  const downloadAllImages = async () => {
    try {
      for (let index = 0; index < images.length; index++) {
        const image = images[index];
        try {
          const fileName = fixCorruptedFilename(image.name || image.url?.split('/').pop() || `image-${index + 1}`);
          await downloadFromBackend(image.url || '', fileName);
          // small spacing to keep browsers happy
          // eslint-disable-next-line no-await-in-loop
          await new Promise((r) => setTimeout(r, 120));
        } catch (err) {
          console.error(`Failed to download image ${index + 1}:`, err);
        }
      }
      message.success(`Downloaded ${images.length} images`);
    } catch (error) {
      console.error('Download all error:', error);
      message.error('Failed to download some images');
    }
  };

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
      if (contextMenuTarget === 'image' && selectedImageIndex !== null) {
        downloadSingleImage(selectedImageIndex);
      } else if (contextMenuTarget === 'file' && selectedFileIndex !== null) {
        downloadSingleFile(selectedFileIndex);
      } else if (contextMenuTarget === 'message') {
        if (images.length === 1) {
          downloadSingleImage(0);
        } else if (files.length === 1) {
          downloadSingleFile(0);
        }
      }
    } else if (key === 'download-all') {
      // Show confirmation dialog
      if (confirm(`Download all ${images.length} images as separate files?`)) {
        downloadAllImages();
      }
    } else if (key === 'del-me') {
      (window as any).dispatchEvent(new CustomEvent('delete-messages', { detail: { ids: [m.id], scope: 'me' } }));
    } else if (key === 'del-both') {
      if (!confirm('Delete this message for both sides?')) return;
      (window as any).dispatchEvent(new CustomEvent('delete-messages', { detail: { ids: [m.id], scope: 'both' } }));
    }
  };

  const bubble = (
      <div 
        ref={ref} 
        data-message-id={m.id} 
        className={`px-3 py-2 rounded-md inline-block w-fit max-w-[70%] overflow-hidden ${isOwn ? 'bg-primary/20' : 'bg-muted/20'}`}
        onContextMenu={(e) => {
          if (!isMedia) return;
          e.preventDefault();
          // If right-click happened on an image item, do not override its context
          const targetEl = e.target as HTMLElement;
          const onImage = !!targetEl.closest('[data-role="chat-image-item"]');
          const onFile = !!targetEl.closest('[data-role="chat-file-item"]');
          if (onImage || onFile) return;
          setContextMenuTarget('message');
          setSelectedImageIndex(null);
          setSelectedFileIndex(null);
        }}
      >
        {selectionMode ? (
          <label className="flex items-center gap-2 mb-1 select-none cursor-pointer">
            <input type="checkbox" checked={!!selected} onChange={() => onToggleSelect?.(m.id)} />
            <span className="text-xs opacity-70">Select</span>
          </label>
        ) : null}

        {isDeletedForMe ? (
          <div className="text-xs italic opacity-70">Deleted by {deletedByLabel}</div>
        ) : (
          <>
        {m.replyToId && originalMessage ? (
          <div 
            onClick={scrollToOriginalMessage}
            className="mb-1 pl-2 border-l-2 border-white/60 text-[12px] opacity-90 max-h-14 overflow-hidden cursor-pointer hover:opacity-100 hover:bg-white/10 rounded transition-all"
          >
            <div className="font-semibold mb-1">
              {originalMessage.from === meId ? (currentUsername || 'You') : (peerUsername || 'Peer')}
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
          <div className="mt-2">
            {(() => {
              const images = m.attachments.filter(a => a.mime?.startsWith('image/'));
              const videos = m.attachments.filter(a => a.mime?.startsWith('video/'));
              const audios = m.attachments.filter(a => a.mime?.startsWith('audio/'));
              const files = m.attachments.filter(a => !a.mime?.startsWith('image/') && !a.mime?.startsWith('video/') && !a.mime?.startsWith('audio/'));

              return (
                <>
                  {/* Images in grid */}
                  {images.length > 0 && (
                    <Image.PreviewGroup>
                      <div className={`grid gap-2 mb-2 ${
                        images.length === 1 ? 'grid-cols-1' :
                        images.length === 2 ? 'grid-cols-2' :
                        images.length === 3 ? 'grid-cols-2' :
                        'grid-cols-2'
                      } max-w-[320px]`}>
                        {images.map((a, idx) => {
                          const absoluteUrl = (a.url?.startsWith('http') ? a.url : (baseURL.replace(/\/$/, '') + a.url));
                          const fileName = fixCorruptedFilename(a.name || a.url?.split('/').pop() || 'image');
                          
                          return (
                            <div 
                              key={idx} 
                              className={`relative border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden ${
                                images.length === 3 && idx === 0 ? 'col-span-2' : ''
                              }`}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setContextMenuTarget('image');
                                setSelectedImageIndex(idx);
                              }}
                              data-role="chat-image-item"
                            >
                              <Image
                                src={absoluteUrl}
                                alt={fileName}
                                className="rounded object-cover w-full"
                                style={{ 
                                  height: images.length === 1 ? 'auto' : '140px',
                                  maxHeight: images.length === 1 ? '240px' : '140px'
                                }}
                                preview={{
                                  src: absoluteUrl,
                                  toolbarRender: () => (
                                    <div className="flex gap-2">
                                      <a 
                                        href={absoluteUrl} 
                                        target="_blank" 
                                        rel="noreferrer" 
                                        className="text-white bg-black/50 px-2 py-1 rounded text-sm hover:bg-black/70"
                                      >
                                        Open
                                      </a>
                                      <a 
                                        href={`${baseURL.replace(/\/$/, '')}${API.download.file(encodeURIComponent(absoluteUrl.split('/').pop() || ''), encodeFilename(fileName))}`}
                                        className="text-white bg-black/50 px-2 py-1 rounded text-sm hover:bg-black/70"
                                      >
                                        Download
                                      </a>
                                    </div>
                                  )
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </Image.PreviewGroup>
                  )}

                  {/* Videos */}
                  {videos.length > 0 && (
                    <div className="flex flex-col gap-1 mb-2">
                      {videos.map((a, idx) => {
                        const absoluteUrl = (a.url?.startsWith('http') ? a.url : (baseURL.replace(/\/$/, '') + a.url));
                        return (
                          <video 
                            key={idx} 
                            src={absoluteUrl} 
                            controls 
                            className="max-w-[280px] max-h-[200px] rounded" 
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Audio */}
                  {audios.length > 0 && (
                    <div className="flex flex-col gap-1 mb-2">
                      {audios.map((a, idx) => {
                        const absoluteUrl = (a.url?.startsWith('http') ? a.url : (baseURL.replace(/\/$/, '') + a.url));
                        return <AudioPlayer key={idx} src={absoluteUrl} />;
                      })}
                    </div>
                  )}

                  {/* Files */}
                  {files.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {files.map((file, idx) => {
                        const absoluteUrl = (file.url?.startsWith('http') ? file.url : (baseURL.replace(/\/$/, '') + file.url));
                        const fileName = fixCorruptedFilename(file.name || file.url?.split('/').pop() || 'file');
                        
                        return (
                          <a
                            key={idx}
                            href={absoluteUrl}
                            target="_blank" 
                            rel="noreferrer" 
                            className="text-xs underline break-all hover:text-blue-600 dark:hover:text-blue-400 p-1 border rounded bg-gray-50 dark:bg-gray-800"
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setContextMenuTarget('file');
                              setSelectedFileIndex(idx);
                            }}
                            data-role="chat-file-item"
                            onClick={(e) => {
                              // فتح في تبويب جديد دون تنزيل تلقائي من المتصفح
                              e.preventDefault();
                              openInViewer(absoluteUrl, fileName, file.mime || null);
                            }}
                          >
                            📎 {fileName}
                          </a>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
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


      </div>
  );

  return (
    <List.Item style={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start', width: '100%' }}>
      {isDeletedForMe
        ? bubble
        : (
          <Dropdown 
            menu={{ 
              items: menuItems as any, 
              onClick: onMenuClick as any 
            }} 
            trigger={["contextMenu"]}
            onOpenChange={(open) => {
              if (!open) {
                setContextMenuTarget(null);
                setSelectedImageIndex(null);
                setSelectedFileIndex(null);
              }
            }}
          >
            {bubble}
          </Dropdown>
        )}
    </List.Item>
  );
}


