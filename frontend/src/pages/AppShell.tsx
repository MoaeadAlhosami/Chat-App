import { Layout, Typography, Button, Space, Badge, Input, List } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useMeQuery } from '../features/auth/api';
import { clearTokens } from '../features/auth/tokenStorage';
import { useNavigate } from 'react-router-dom';
import ThemeToggle from '../components/ThemeToggle';
import LanguageSwitch from '../components/LanguageSwitch';
import { usePresence } from '../features/presence/usePresence';
import PeerSelector from '../features/presence/PeerSelector';
import OnlineList from '../features/presence/OnlineList';
import PresenceStatus from '../features/presence/PresenceStatus';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { buildConversationId, useMessagesQuery, useSendMessage, useSubscribeNewMessages, useReceipts, useOutboxResender, useDeleteMessages, useEditMessage } from '../features/chat/api';
import { useQuery } from '@tanstack/react-query';
import MessageItem from '../features/chat/MessageItem';
import { http } from '../config/http';
import { API } from '../config/endpoints';
import VoiceNoteRecorder from '../features/chat/VoiceNoteRecorder';
import { getSocket } from '../utils/socket';

const { Header, Content } = Layout;

export default function AppShell() {
  const { data: user } = useMeQuery(true);
  const nav = useNavigate();
  usePresence();
  const onlineCount = useSelector((s: RootState) => s.presence.onlineUserIds.length);
  const peerId = useSelector((s: RootState) => s.presence.selectedPeerId || '');
  const convId = user && peerId ? buildConversationId(user.id, peerId) : null;
  const { data: messages } = useMessagesQuery(convId);
  const send = useSendMessage();
  useSubscribeNewMessages(convId);
  const [textValue, setTextValue] = useState('');
  const receipts = useReceipts();
  useOutboxResender();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [showRecorder, setShowRecorder] = useState(false);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [replyTo, setReplyTo] = useState<import('../features/chat/api').ChatMessage | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const del = useDeleteMessages();
  const [editTarget, setEditTarget] = useState<import('../features/chat/api').ChatMessage | null>(null);
  const editMut = useEditMessage();
  // In-chat search UI state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCount, setSearchCount] = useState(0);
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [searchIndex, setSearchIndex] = useState(0);

  // Get peer username for reply card
  const { data: peerUser } = useQuery({
    queryKey: ['user', peerId],
    queryFn: async () => {
      if (!peerId) return null as any;
      const { data } = await http.get<{ user: { id: string; username: string; lastSeen: number } }>(API.users.get(peerId));
      return data.user;
    },
    enabled: !!peerId
  });

  // Listen for reply trigger from message items
  useEffect(() => {
    const handler = (e: any) => setReplyTo(e.detail?.message || null);
    window.addEventListener('reply-to', handler as EventListener);
    return () => window.removeEventListener('reply-to', handler as EventListener);
  }, []);

  useEffect(() => {
    // scroll to bottom on first render and when new messages arrive
    if (bottomRef.current) bottomRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [messages?.length]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollToLatest(distanceFromBottom > 64);
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true } as any);
    return () => { el.removeEventListener('scroll', onScroll as any); };
  }, [scrollRef.current]);

  // Listen for edit trigger from message items
  useEffect(() => {
    const handler = (e: any) => {
      const msg = e.detail?.message;
      if (!msg) return;
      // Block edit if message deleted for both
      if (msg.deletedForFrom && msg.deletedForTo) return;
      setEditTarget(msg);
      setReplyTo(null);
      setTextValue(msg.text || '');
    };
    window.addEventListener('edit-message', handler as EventListener);
    return () => window.removeEventListener('edit-message', handler as EventListener);
  }, []);

  // Listen for single-message delete from context menu
  useEffect(() => {
    const handler = (e: any) => {
      if (!convId) return;
      const ids = e.detail?.ids as string[];
      const scope = e.detail?.scope as 'me' | 'both';
      if (!ids?.length) return;
      // If we are editing a message that is getting deleted, abort edit
      if (editTarget && ids.includes(editTarget.id)) setEditTarget(null);
      // If we are replying to a message that is getting deleted for both, abort reply
      if (replyTo && ids.includes(replyTo.id) && scope === 'both') setReplyTo(null);
      del.mutate({ convId, messageIds: ids, scope });
    };
    window.addEventListener('delete-messages', handler as EventListener);
    return () => window.removeEventListener('delete-messages', handler as EventListener);
  }, [convId, del, editTarget, replyTo]);

  // Keyboard shortcut: Ctrl+F to open in-chat search; Esc to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => {
          const inp = document.getElementById('chat-search-input') as HTMLInputElement | null;
          inp?.focus();
          inp?.select?.();
        }, 0);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
        setSearchCount(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen]);

  // Compute matches count when query changes
  useEffect(() => {
    if (!messages || !searchQuery.trim()) { setSearchCount(0); return; }
    const q = searchQuery.trim().toLowerCase();
    const ids: string[] = [];
    for (const m of messages) {
      const textHit = m.text && m.text.toLowerCase().includes(q);
      const attachHit = Array.isArray(m.attachments) && (m.attachments[0]?.name as any)?.toLowerCase?.().includes(q);
      if (textHit || attachHit) ids.push(m.id);
    }
    setSearchResults(ids);
    setSearchCount(ids.length);
    setSearchIndex(0);
    if (ids.length > 0) {
      setTimeout(() => {
        const el = document.querySelector(`[data-message-id="${ids[0]}"]`) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-2','ring-primary');
          setTimeout(() => el.classList.remove('ring-2','ring-primary'), 1200);
        }
      }, 0);
    }
  }, [messages, searchQuery]);

  function goto(delta: number) {
    if (searchResults.length === 0) return;
    const next = (searchIndex + delta + searchResults.length) % searchResults.length;
    setSearchIndex(next);
    const id = searchResults[next];
    const el = document.querySelector(`[data-message-id="${id}"]`) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2','ring-primary');
      setTimeout(() => el.classList.remove('ring-2','ring-primary'), 1200);
    }
  }

  return (
    <Layout style={{ minHeight: '100%' }}>
      <Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography.Title level={3} style={{ margin: 0, color: 'white' }}>
          Chat App (Protected)
        </Typography.Title>
        <Space>
          {user ? <PeerSelector meId={user.id} /> : null}
          <Badge count={onlineCount} color="green" title="Online users"/>
          <LanguageSwitch />
          <ThemeToggle />
          <Button onClick={() => { clearTokens(); nav('/login', { replace: true }); }}>Logout</Button>
        </Space>
      </Header>
      <Content className="p-6">
        <div className="mx-auto grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4">
          <div className="rounded-lg border border-muted/30 p-4 bg-white/70 dark:bg-black/20 h-[60vh] hidden md:block">
            {user ? <OnlineList meId={user.id} /> : null}
          </div>
          <div className="rounded-lg border border-muted/30 p-6 bg-white/70 dark:bg-black/20">
            <div className="flex items-center justify-between">
            <p className="text-lg">Welcome {user?.username}</p>
              <PresenceStatus />
            </div>
            <p className="text-muted mt-2">Select a peer to chat. Presence updates live.</p>
            {convId ? (
              <>
                {searchOpen ? (
                  <div className="mt-2 p-2 rounded bg-black/5 dark:bg-white/5 flex items-center gap-2">
                    <input
                      id="chat-search-input"
                      className="flex-1 bg-transparent outline-none px-2 py-1 border rounded"
                      placeholder="Search in conversation..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <span className="text-xs opacity-70">{searchCount > 0 ? `${searchIndex+1}/${searchCount}` : '0 results'}</span>
                    <Button size="small" onClick={() => goto(-1)} disabled={searchCount===0}>Prev</Button>
                    <Button size="small" onClick={() => goto(1)} disabled={searchCount===0}>Next</Button>
                    <Button size="small" onClick={() => { setSearchOpen(false); setSearchQuery(''); setSearchCount(0); }}>Close</Button>
                  </div>
                ) : null}
                <div className="flex items-center gap-2 mt-2">
                  {!selectMode ? (
                    <>
                      <Button size="small" onClick={() => { setSelectMode(true); setSelectedIds([]); }}>Select</Button>
                      <Button size="small" onClick={() => setSearchOpen((v) => !v)}>Search</Button>
                      <Button size="small" danger onClick={async () => {
                        if (!peerId) return;
                        if (!confirm('Are you sure you want to delete this conversation for both sides?')) return;
                        await http.delete(API.conversations.delete(peerId));
                        const conv = buildConversationId(user!.id, peerId);
                        try { (await import('../features/chat/outbox')).outboxClearConversation(conv); } catch {}
                      }}>Delete conversation</Button>
                    </>
                  ) : (
                    <>
                      <Button size="small" onClick={() => { setSelectMode(false); setSelectedIds([]); }}>Cancel</Button>
                      <Button size="small" danger disabled={selectedIds.length===0} onClick={() => {
                        if (!convId || selectedIds.length===0) return;
                        del.mutate({ convId, messageIds: selectedIds, scope: 'me' });
                        setSelectedIds([]);
                        setSelectMode(false);
                      }}>Delete for me</Button>
                      <Button size="small" danger disabled={selectedIds.length===0} onClick={() => {
                        if (!convId || selectedIds.length===0) return;
                        if (!confirm('Delete for both sides? This cannot be undone.')) return;
                        del.mutate({ convId, messageIds: selectedIds, scope: 'both' });
                        setSelectedIds([]);
                        setSelectMode(false);
                      }}>Delete for both</Button>
                      <span className="text-xs opacity-70">{selectedIds.length} selected</span>
                    </>
                  )}
                </div>
                <div className="mt-4 max-h-[50vh] overflow-auto" ref={scrollRef}>
                  <List
                    size="small"
                    bordered
                    rowKey="id"
                    dataSource={[...((messages || []) as any)].sort((a,b)=> (a.createdAt||0)-(b.createdAt||0))}
                    renderItem={(m) => (
                      <MessageItem
                        m={m}
                        isOwn={m.from === user?.id}
                        currentUserId={user!.id}
                        convId={convId!}
                        onSeen={receipts.seen}
                        selectionMode={selectMode}
                        selected={selectedIds.includes(m.id)}
                        onToggleSelect={(id) => {
                          setSelectedIds((arr) => arr.includes(id) ? arr.filter(x=>x!==id) : [...arr, id]);
                        }}
                        highlightQuery={searchOpen ? searchQuery : ''}
                      />
                    )}
                  />
                  <div ref={bottomRef} />
                </div>
                <div id="typing-indicator" className="mt-3 text-xs opacity-70" />
                <div className="mt-2 flex flex-col gap-2">
                  {editTarget ? (
                    <div className="rounded border border-primary/40 bg-primary/10 p-2 text-xs max-w-full">
                      <div className="flex items-center justify-between">
                        <span className="opacity-70">Editing</span>
                        <button onClick={() => { setEditTarget(null); setTextValue(''); }} className="opacity-70">✕</button>
                      </div>
                      <div className="mt-1 text-sm line-clamp-2">
                        <span className="whitespace-pre-wrap break-words">
                          {(editTarget.text && editTarget.text.length > 100)
                            ? editTarget.text.substring(0, 100) + '...'
                            : (editTarget.text || (editTarget.attachments?.[0]?.name || editTarget.attachments?.[0]?.mime) || 'Attachment')}
                        </span>
                      </div>
                    </div>
                  ) : null}
                  {replyTo ? (
                    <div className="rounded border border-primary/40 bg-primary/10 p-2 text-xs max-w-full">
                      <div className="flex items-center justify-between">
                        <span className="opacity-70">Replying to</span>
                        <button onClick={() => setReplyTo(null)} className="opacity-70">✕</button>
                      </div>
                      <div className="mt-1 text-sm line-clamp-2">
                        <span className="font-semibold mr-1">
                          {replyTo.from === user?.id ? user?.username : (peerUser?.username || 'Peer')}
                        </span>
                        <span className="whitespace-pre-wrap break-words">
                          {(replyTo.text && replyTo.text.length > 100) 
                            ? replyTo.text.substring(0, 100) + '...' 
                            : (replyTo.text || (replyTo.attachments?.[0]?.name || replyTo.attachments?.[0]?.mime) || 'Attachment')}
                        </span>
                      </div>
                    </div>
                  ) : null}
                  <div className="flex gap-2 items-center">
                  <Input.TextArea
                    placeholder="Type a message (Shift+Enter for new line)"
                    autoSize={{ minRows: 1, maxRows: 4 }}
                    value={textValue}
                    onChange={async (e) => {
                      const v = e.target.value;
                      setTextValue(v);
                      if (convId) {
                        // socket-based typing with simple throttle
                        const s = getSocket();
                        const last = (window as any).__lastTypingTs || 0;
                        const nowTs = Date.now();
                        if (nowTs - last > 1200) {
                          (window as any).__lastTypingTs = nowTs;
                          s.emit('presence:typing', { convId });
                        }
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        if (editTarget) { setEditTarget(null); setTextValue(''); }
                        if (replyTo) setReplyTo(null);
                      }
                    }}
                    onPressEnter={(e) => {
                      if (e.shiftKey) {
                        // allow newline
                        e.preventDefault();
                        setTextValue((prev) => prev + "\n");
                        return;
                      }
                      e.preventDefault();
                      const t = textValue.trim();
                      if (!t) return;
                      if (editTarget) {
                        editMut.mutate({ convId: convId!, messageId: editTarget.id, text: t });
                        setEditTarget(null);
                        setTextValue('');
                        return;
                      }
                      const now = Date.now();
                      const clientId = (crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${now}`;
                      send.mutate({ toUserId: peerId, text: t, clientId, createdAt: now, ...(replyTo ? { replyToId: replyTo.id } : {}) });
                      setTextValue('');
                      if (replyTo) setReplyTo(null);
                    }}
                  />
                  <Button type="primary" onClick={() => {
                    const t = textValue.trim();
                    if (!t) return;
                    if (editTarget) {
                      editMut.mutate({ convId: convId!, messageId: editTarget.id, text: t });
                      setEditTarget(null);
                      setTextValue('');
                      return;
                    }
                    const now = Date.now();
                    const clientId = (crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${now}`;
                    send.mutate({ toUserId: peerId, text: t, clientId, createdAt: now, ...(replyTo ? { replyToId: replyTo.id } : {}) });
                    setTextValue('');
                    if (replyTo) setReplyTo(null);
                  }}>{editTarget ? 'Save' : 'Send'}</Button>
                  <label className="inline-flex items-center justify-center px-3 py-1.5 border rounded cursor-pointer">
                    <input type="file" accept="image/*,application/pdf,audio/*" hidden onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const form = new FormData();
                      form.append('file', file);
                      try {
                        const { data } = await http.post(API.upload.file, form, { headers: { 'Content-Type': 'multipart/form-data' } });
                        const now2 = Date.now();
                        const clientId2 = (crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${now2}`;
                        send.mutate({ toUserId: peerId, attachments: [{ url: data.url, mime: data.mime, name: data.name, size: data.size }], clientId: clientId2, createdAt: now2 });
                      } catch (err) { console.error(err); }
                    }} />
                    Attach
                  </label>
                  <Button type="default" shape="circle" onClick={() => setShowRecorder(v => !v)} title="Record voice">
                    🎤
                  </Button>
                  <Button danger onClick={async () => {
                    if (!peerId) return;
                    // تأكيد قبل الحذف
                    if (!confirm('Are you sure you want to delete this conversation for both sides?')) return;
                    await http.delete(API.conversations.delete(peerId));
                    const conv = buildConversationId(user!.id, peerId);
                    // مسح outbox للمحادثة
                    try { (await import('../features/chat/outbox')).outboxClearConversation(conv); } catch {}
                    // تفريغ الرسائل في الكاش محلياً (سيأتي أيضاً حدث من السوكيت)
                    (await import('@tanstack/react-query')).QueryClient; // noop for types
                    // كاختصار، أعتمد على حدث conversation:deleted لتفريغ الكاش
                  }}>Delete</Button>
                  </div>
                </div>
                {showScrollToLatest ? (
                  <div className="fixed right-6 bottom-24 z-10">
                    <Button type="primary" shape="round" onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}>
                      Go to latest
                    </Button>
                  </div>
                ) : null}
                {showRecorder ? (
                  <div className="mt-2">
                    <VoiceNoteRecorder
                      onCancel={() => setShowRecorder(false)}
                      onStop={async (blob) => {
                        const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' });
                        const form = new FormData();
                        form.append('file', file);
                        try {
                          const { data } = await http.post(API.upload.file, form, { headers: { 'Content-Type': 'multipart/form-data' } });
                          const now2 = Date.now();
                          const clientId2 = (crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${now2}`;
                          send.mutate({ toUserId: peerId, attachments: [{ url: data.url, mime: data.mime, name: data.name, size: data.size }], clientId: clientId2, createdAt: now2 });
                          setShowRecorder(false);
                        } catch (err) { console.error(err); }
                      }}
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <p className="mt-4">No peer online to chat yet.</p>
            )}
          </div>
        </div>
      </Content>
    </Layout>
  );
}
