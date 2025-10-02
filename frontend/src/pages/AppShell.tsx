import { Input, List, Tooltip, message, Popconfirm, Dropdown } from 'antd';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useMeQuery } from '../features/auth/api';
import { Link } from 'react-router-dom';
import ChatLayout from '../components/chat/ChatLayout';
import { usePresence } from '../features/presence/usePresence';
// import PeerSelector from '../features/presence/PeerSelector';
// import OnlineList from '../features/presence/OnlineList';
import ConversationsList from '../components/chat/ConversationsList';
// import PresenceStatus from '../features/presence/PresenceStatus';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { buildConversationId, useMessagesQuery, useSendMessage, useSubscribeNewMessages, useReceipts, useOutboxResender, useDeleteMessages, useEditMessage } from '../features/chat/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import MessageItem from '../features/chat/MessageItem';
import { http, baseURL } from '../config/http';
import { API } from '../config/endpoints';
import VoiceNoteRecorder from '../features/chat/VoiceNoteRecorder';
// import { fixCorruptedFilename } from '../utils/encoding';
import { getSocket } from '../utils/socket';
import { FiImage, FiPaperclip, FiMic, FiSend } from 'react-icons/fi';
import { encryptText, randomBytes, importAesKey, encryptBytes, toB64 } from '../features/chat/crypto';
import { ensureOwnKeypair, uploadOwnPublicKey, getPeerPublicKey, getDerivedKeyForPeer } from '../features/chat/e2ee';

// const { Header, Content } = Layout; // legacy

export default function AppShell() {
  const { data: user } = useMeQuery(true);
  usePresence();
  const peerId = useSelector((s: RootState) => s.presence.selectedPeerId || '');
  const onlineUserIds = useSelector((s: RootState) => s.presence.onlineUserIds);
  const isOnline = onlineUserIds.includes(peerId);
  const convId = user && peerId ? buildConversationId(user.id, peerId) : null;
  const { data: messages } = useMessagesQuery(convId);
  const send = useSendMessage();
  useSubscribeNewMessages(convId);
  
  // Clear unread count when entering a conversation
  const qc = useQueryClient();
  useEffect(() => {
    if (convId) {
      qc.setQueryData<any[]>(['conversations'], (old) => {
        if (!old) return old;
        const list = [...old];
        const idx = list.findIndex((c) => c.convId === convId);
        if (idx >= 0) {
          list[idx] = { ...list[idx], unread: 0 };
        }
        return list;
      });
    }
  }, [convId, qc]);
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
  // Delete conversation handler
  const handleDeleteConversation = useCallback(async (scope: 'me' | 'both') => {
    if (!peerId || !user) return;
    try {
      if (scope === 'me') {
        console.log('Hiding conversation for user:', peerId);
        await http.post(API.conversations.hide(peerId));
        message.success('Conversation hidden from your list');
        qc.invalidateQueries({ queryKey: ['conversations'] });
        qc.invalidateQueries({ queryKey: ['messages', convId] });
        console.log('Conversation and messages hidden successfully, invalidated queries');
        // Don't clear peerId - stay in conversation view but hide from sidebar
      } else {
        await http.delete(API.conversations.delete(peerId));
        message.success('Conversation deleted for both');
        qc.invalidateQueries({ queryKey: ['conversations'] });
        qc.invalidateQueries({ queryKey: ['messages', convId] });
        // Don't clear peerId - stay in conversation view
      }
    } catch {
      message.error('Failed to delete conversation');
    }
  }, [peerId, user, qc, convId]);

  const [editTarget, setEditTarget] = useState<import('../features/chat/api').ChatMessage | null>(null);
  const editMut = useEditMessage();
  // In-chat search UI state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCount, setSearchCount] = useState(0);
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [searchIndex, setSearchIndex] = useState(0);

  // Attachment basket state
  const [tempAttachments, setTempAttachments] = useState<File[]>([]);
  const [attachmentType, setAttachmentType] = useState<'media' | 'files' | null>(null);
  const [uploading, setUploading] = useState(false);
  // E2EE readiness flags (optional)
  const [, setMyKeysReady] = useState(false);
  const [, setPeerKeyReady] = useState(false);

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

  // Handle text input change with typing indicator
  const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    setTextValue(v);
    if (convId && v.trim()) {
      // socket-based typing with throttle
      const s = getSocket();
      const last = (window as any).__lastTypingTs || 0;
      const nowTs = Date.now();
      if (nowTs - last > 1500) {
        (window as any).__lastTypingTs = nowTs;
        s.emit('presence:typing', { convId });
      }
    }
  }, [convId]);

  // E2EE: ensure we have a key pair; upload public key
  useEffect(() => {
    (async () => {
      await ensureOwnKeypair();
      await uploadOwnPublicKey();
      setMyKeysReady(true);
    })();
  }, []);

  useEffect(() => {
    (async () => {
      if (!peerId) { setPeerKeyReady(false); return; }
      const k = await getPeerPublicKey(peerId);
      setPeerKeyReady(!!k);
    })();
  }, [peerId]);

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
    const meId = user?.id || localStorage.getItem('me_id') || '';
    
    for (const m of messages) {
      // Skip deleted messages
      const isDeletedForMe = (meId === m.from ? m.deletedForFrom : m.deletedForTo) ? true : false;
      if (isDeletedForMe) continue;
      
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
  }, [messages, searchQuery, user?.id]);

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

  // Handle file selection for media (images/videos)
  const handleMediaSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    
    // Check if mixing types
    if (attachmentType === 'files') {
      message.warning('Cannot mix media and files. Clear current files first.');
      return;
    }
    
    // Check file sizes
    const oversized = files.filter(f => f.size > 50 * 1024 * 1024);
    if (oversized.length > 0) {
      message.error(`Files too large (>50MB): ${oversized.map(f => f.name).join(', ')}`);
      return;
    }
    
    // Add to basket
    setTempAttachments(prev => [...prev, ...files]);
    setAttachmentType('media');
    e.target.value = ''; // Reset input
  };

  // Handle file selection for documents
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    
    // Check if mixing types
    if (attachmentType === 'media') {
      message.warning('Cannot mix files and media. Clear current media first.');
      return;
    }
    
    // Check file sizes
    const oversized = files.filter(f => f.size > 50 * 1024 * 1024);
    if (oversized.length > 0) {
      message.error(`Files too large (>50MB): ${oversized.map(f => f.name).join(', ')}`);
      return;
    }
    
    // Add to basket
    setTempAttachments(prev => [...prev, ...files]);
    setAttachmentType('files');
    e.target.value = ''; // Reset input
  };

  // Remove file from basket
  const removeAttachment = (index: number) => {
    setTempAttachments(prev => {
      const updated = prev.filter((_, i) => i !== index);
      if (updated.length === 0) setAttachmentType(null);
      return updated;
    });
  };

  // Clear all attachments
  const clearAttachments = () => {
    setTempAttachments([]);
    setAttachmentType(null);
  };

  // Handle sending message with attachments
  const handleSendMessage = async () => {
    if (!peerId) return;
    
    setUploading(true);
    try {
      const text = textValue.trim();
      
      if (tempAttachments.length === 0) {
        // Text only message
        if (!text) return;
        if (editTarget) {
          editMut.mutate({ convId: convId!, messageId: editTarget.id, text });
          setEditTarget(null);
          setTextValue('');
          return;
        }
          const now = Date.now();
          const clientId = (crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${now}`;
          let payload: any = { toUserId: peerId, clientId, createdAt: now, ...(replyTo ? { replyToId: replyTo.id } : {}) };
          try {
            if (text) {
              const key = await getDerivedKeyForPeer(peerId);
              if (key) {
                const { ivB64, ctB64 } = await encryptText(key, text);
                payload.enc = { v: 1, alg: 'AES-GCM', iv: ivB64, ct: ctB64 };
              } else {
                payload.text = text;
              }
            }
          } catch {
            payload.text = text;
          }
          send.mutate(payload);
        setTextValue('');
        if (replyTo) setReplyTo(null);
        return;
      }

      // Upload files first
      const uploadPromises = tempAttachments.map(async (file) => {
        try {
          const form = new FormData();
          form.append('file', file);
          const { data } = await http.post(API.upload.file, form, { headers: { 'Content-Type': 'multipart/form-data' } });
          
          // Use the original file name for display; backend handles correct filename on download
          const displayName = file.name;
          
          // Encrypt attachment if possible
          const key = await getDerivedKeyForPeer(peerId);
          if (!key) {
            return { url: data.url, mime: data.mime, name: displayName, size: data.size };
          }
          // fetch file bytes back (we could encrypt before upload, but keep server unchanged for now)
          const absUrl = data.url?.startsWith('http') ? data.url : (baseURL.replace(/\/$/, '') + data.url);
          const resp = await fetch(absUrl);
          const buf = await resp.arrayBuffer();
          // derive per-file key and encrypt
          const fileKeyRaw = randomBytes(32);
          const fileKey = await importAesKey(fileKeyRaw);
          const { ivB64, ct } = await encryptBytes(fileKey, buf);
          // wrap file key with conversation key using AES-GCM once
          const bufKey = fileKeyRaw.buffer.slice(0);
          const { ivB64: kwIv, ct: wrapped } = await encryptBytes(key, bufKey as ArrayBuffer);
          const encBlob = new Blob([ct], { type: data.mime });
          const encUrl = URL.createObjectURL(encBlob);
          return { encUrl, mime: data.mime, name: displayName, size: data.size, iv: ivB64, keyWrap: `${kwIv}:${toB64(new Uint8Array(wrapped))}` } as any;
        } catch (error: any) {
          console.error(`Failed to upload ${file.name}:`, error);
          const errorMsg = error.response?.data?.message || `Failed to upload ${file.name}`;
          message.error(errorMsg);
          throw error;
        }
      });

      const attachments = await Promise.all(uploadPromises);

      if (attachmentType === 'media') {
        // Send all media in one message with optional text
          const now = Date.now();
          const clientId = (crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${now}`;
          let payload: any = { toUserId: peerId, attachments, clientId, createdAt: now, ...(replyTo ? { replyToId: replyTo.id } : {}) };
          try {
            if (text) {
              const key = await getDerivedKeyForPeer(peerId);
              if (key) {
                const { ivB64, ctB64 } = await encryptText(key, text);
                payload.enc = { v: 1, alg: 'AES-GCM', iv: ivB64, ct: ctB64 };
              } else {
                payload.text = text;
              }
            }
          } catch {
            if (text) payload.text = text;
          }
          send.mutate(payload);
      } else {
        // Send files as separate messages, text with first file
        for (let i = 0; i < attachments.length; i++) {
          const now = Date.now() + i; // Slight offset for ordering
          const clientId = (crypto as any).randomUUID ? (crypto as any).randomUUID() : `temp-${now}`;
            let payload: any = { toUserId: peerId, attachments: [attachments[i]], clientId, createdAt: now, ...(replyTo && i === 0 ? { replyToId: replyTo.id } : {}) };
            try {
              if (i === 0 && text) {
                const key = await getDerivedKeyForPeer(peerId);
                if (key) {
                  const { ivB64, ctB64 } = await encryptText(key, text);
                  payload.enc = { v: 1, alg: 'AES-GCM', iv: ivB64, ct: ctB64 };
                } else {
                  payload.text = text;
                }
              }
            } catch {
              if (i === 0 && text) payload.text = text;
            }
            send.mutate(payload);
        }
      }

      // Clear everything
      setTextValue('');
      clearAttachments();
      if (replyTo) setReplyTo(null);
      if (editTarget) setEditTarget(null);

    } catch (err) {
      console.error('Failed to send message:', err);
      message.error('Failed to send message. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <ChatLayout
      sidebar={user ? <ConversationsList meId={user.id} /> : null}
      header={user && peerId ? (
        <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-4 px-4 py-3">
            {peerUser?.avatarUrl ? (
              <img 
                src={peerUser.avatarUrl} 
                alt={peerUser.username}
                className="w-10 h-10 rounded-full object-cover shadow-sm"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-white flex items-center justify-center text-sm font-semibold shadow-sm">
                {(peerUser?.username || '?').slice(0,1).toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="truncate font-semibold text-gray-900 dark:text-gray-100">{peerUser?.username || 'Select a peer'}</h2>
                <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-gray-400'}`}></div>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                {isOnline ? 'Online now' : 'Last seen recently'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                className="w-9 h-9 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center transition-colors"
                onClick={() => setSearchOpen(v => !v)}
                aria-label="Search in chat"
              >
                <svg className="w-4 h-4 text-gray-600 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </button>
              {convId && (
                <>
                  {selectMode && selectedIds.length > 0 && (
                    <Dropdown
                      menu={{
                        items: [
                          {
                            key: 'delete-me',
                            label: (
                              <Popconfirm
                                title={`Delete ${selectedIds.length} message(s) for me?`}
                                description="Messages will only be deleted from your side"
                                okText="Delete for me"
                                cancelText="Cancel"
                                okButtonProps={{ danger: true }}
                                onConfirm={() => {
                                  del.mutate({ convId: convId!, messageIds: selectedIds, scope: 'me' });
                                  setSelectedIds([]);
                                  setSelectMode(false);
                                }}
                              >
                                <span className="text-orange-600">Delete for me</span>
                              </Popconfirm>
                            )
                          },
                          {
                            key: 'delete-both',
                            label: (
                              <Popconfirm
                                title={`Delete ${selectedIds.length} message(s) for everyone?`}
                                description="Messages will be deleted for both you and the recipient"
                                okText="Delete for everyone"
                                cancelText="Cancel"
                                okButtonProps={{ danger: true }}
                                onConfirm={() => {
                                  del.mutate({ convId: convId!, messageIds: selectedIds, scope: 'both' });
                                  setSelectedIds([]);
                                  setSelectMode(false);
                                }}
                              >
                                <span className="text-red-600">Delete for everyone</span>
                              </Popconfirm>
                            )
                          }
                        ]
                      }}
                      trigger={['click']}
                    >
                      <button className="px-3 py-1.5 text-sm bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded-lg hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors flex items-center gap-1">
                        Delete ({selectedIds.length})
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    </Dropdown>
                  )}
                  {/* Delete conversation button */}
                  <Dropdown
                    menu={{
                      items: [
                        {
                          key: 'select-messages',
                          label: (
                            <span 
                              className="text-blue-600 cursor-pointer"
                              onClick={() => {
                                setSelectMode(!selectMode);
                                setSelectedIds([]);
                              }}
                            >
                              {selectMode ? 'Cancel Select' : 'Select Messages'}
                            </span>
                          )
                        },
                        {
                          key: 'del-conv-me',
                          label: (
                            <Popconfirm
                              title={`Delete this conversation for me?`}
                              description="This will remove it from your sidebar. The peer keeps their copy."
                              okText="Delete for me"
                              cancelText="Cancel"
                              okButtonProps={{ danger: true }}
                              onConfirm={() => handleDeleteConversation('me')}
                            >
                              <span className="text-orange-600">Delete conversation (me)</span>
                            </Popconfirm>
                          )
                        },
                        {
                          key: 'del-conv-both',
                          label: (
                            <Popconfirm
                              title={`Delete this conversation for both?`}
                              description="This will delete all messages for both sides."
                              okText="Delete for both"
                              cancelText="Cancel"
                              okButtonProps={{ danger: true }}
                              onConfirm={() => handleDeleteConversation('both')}
                            >
                              <span className="text-red-600">Delete conversation (both)</span>
                            </Popconfirm>
                          )
                        }
                      ]
                    }}
                    trigger={["click"]}
                  >
                    <button className="px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">More</button>
                  </Dropdown>
                </>
              )}
              <Link 
                to="/profile" 
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
              >
                {user?.avatarUrl ? (
                  <img 
                    src={user.avatarUrl} 
                    alt={user.username}
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-white flex items-center justify-center text-xs font-semibold">
                    {user?.username?.slice(0, 1)?.toUpperCase() || 'U'}
                  </div>
                )}
                Profile
              </Link>
            </div>
          </div>
          
          {/* Search Bar */}
          {searchOpen && (
            <div className="px-4 pb-3">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                <input
                  className="flex-1 bg-white dark:bg-gray-700 outline-none px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Search in conversation..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <span className="text-xs text-gray-600 dark:text-gray-400 min-w-[60px] text-center">
                  {searchCount > 0 ? `${searchIndex+1}/${searchCount}` : '0 results'}
                </span>
                <button 
                  onClick={() => goto(-1)} 
                  disabled={searchCount === 0}
                  className="w-8 h-8 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ↑
                </button>
                <button 
                  onClick={() => goto(1)} 
                  disabled={searchCount === 0}
                  className="w-8 h-8 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ↓
                </button>
                <button 
                  onClick={() => { setSearchOpen(false); setSearchQuery(''); setSearchCount(0); }}
                  className="w-8 h-8 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center transition-colors"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
      messages={convId ? (
        <div ref={scrollRef} className="max-h-full overflow-auto">
          {(() => {
            const sorted = [...((messages || []) as any)].sort((a,b)=> (a.createdAt||0)-(b.createdAt||0));
            const items: any[] = [];
            let lastDay: string | null = null;
            for (const m of sorted) {
              const day = new Date(m.createdAt || 0).toDateString();
              if (day !== lastDay) {
                items.push({ key: `sep-${day}-${m.createdAt}`, type: 'separator', label: new Date(m.createdAt||0).toLocaleDateString() });
                lastDay = day;
              }
              items.push({ ...m, type: 'message' });
            }
            return (
              <List
                size="small"
                rowKey={(it:any) => it.id || it.key}
                dataSource={items}
                renderItem={(it: any) => (
                  it.type === 'separator' ? (
                    <div className="my-3 flex items-center justify-center">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10">{it.label}</span>
                    </div>
                  ) : (
                    <MessageItem
                        m={it}
                        isOwn={it.from === user?.id}
                        currentUserId={user!.id}
                        currentUsername={user?.username}
                        peerUsername={peerUser?.username}
                        convId={convId!}
                        onSeen={receipts.seen}
                        selectionMode={selectMode}
                        selected={selectedIds.includes(it.id)}
                        onToggleSelect={(id) => {
                          setSelectedIds((arr) => arr.includes(id) ? arr.filter(x=>x!==id) : [...arr, id]);
                        }}
                        highlightQuery={searchOpen ? searchQuery : ''}
                      />
                  )
                )}
              />
            );
          })()}
          <div ref={bottomRef} />
          <div id="typing-indicator" className="mt-3 text-xs opacity-70" />
          {showScrollToLatest ? (
            <div className="fixed right-6 bottom-24 z-10">
              <button 
                onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="w-12 h-12 bg-blue-500 hover:bg-blue-600 text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center"
                title="Go to latest"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-4">No peer online to chat yet.</p>
      )}
      composer={(
        <div className="flex flex-col gap-3">
          {editTarget ? (
            <div className="rounded-xl bg-gradient-to-r from-orange-50 to-red-50 dark:from-orange-900/20 dark:to-red-900/20 border border-orange-200 dark:border-orange-700 p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-1 h-4 bg-orange-500 rounded-full"></div>
                  <span className="text-xs font-medium text-orange-700 dark:text-orange-300">Editing message</span>
                </div>
                <button 
                  onClick={() => { setEditTarget(null); setTextValue(''); }} 
                  className="w-6 h-6 rounded-full hover:bg-orange-200 dark:hover:bg-orange-800 flex items-center justify-center text-orange-600 dark:text-orange-400"
                >
                  ✕
                </button>
              </div>
              <div className="text-sm text-orange-800 dark:text-orange-200 line-clamp-2">
                {(editTarget.text && editTarget.text.length > 80)
                  ? editTarget.text.substring(0, 80) + '...'
                  : (editTarget.text || 'Attachment')}
              </div>
            </div>
          ) : null}
          {replyTo ? (
            <div className="rounded-xl bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border border-green-200 dark:border-green-700 p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-1 h-4 bg-green-500 rounded-full"></div>
                  <span className="text-xs font-medium text-green-700 dark:text-green-300">
                    Replying to {replyTo.from === user?.id ? 'yourself' : (peerUser?.username || 'peer')}
                  </span>
                </div>
                <button 
                  onClick={() => setReplyTo(null)} 
                  className="w-6 h-6 rounded-full hover:bg-green-200 dark:hover:bg-green-800 flex items-center justify-center text-green-600 dark:text-green-400"
                >
                  ✕
                </button>
              </div>
              <div className="text-sm text-green-800 dark:text-green-200 line-clamp-2">
                {(replyTo.text && replyTo.text.length > 80) 
                  ? replyTo.text.substring(0, 80) + '...' 
                  : (replyTo.text || 'Attachment')}
              </div>
            </div>
          ) : null}
          {tempAttachments.length > 0 && (
            <div className="rounded-xl bg-gradient-to-r from-gray-50 to-slate-50 dark:from-gray-900/20 dark:to-slate-900/20 border border-gray-200 dark:border-gray-700 p-3">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-1 h-4 bg-gray-500 rounded-full"></div>
                  <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    {attachmentType === 'media' ? '📸 Media' : '📎 Files'} ({tempAttachments.length})
                  </span>
                </div>
                <button 
                  onClick={clearAttachments}
                  className="w-6 h-6 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 flex items-center justify-center text-gray-600 dark:text-gray-400"
                >
                  ✕
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {tempAttachments.map((file, index) => (
                  <div key={index} className="relative flex-shrink-0">
                    {attachmentType === 'media' && file.type.startsWith('image/') ? (
                      <div className="relative">
                        <img
                          src={URL.createObjectURL(file)}
                          alt={file.name}
                          className="w-14 h-14 object-cover rounded-lg border-2 border-white shadow-sm"
                        />
                        <button
                          onClick={() => removeAttachment(index)}
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white hover:bg-red-600 flex items-center justify-center text-xs shadow-sm"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div className="w-14 h-14 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 flex flex-col items-center justify-center relative text-xs p-1">
                        <FiPaperclip className="w-4 h-4 mb-1 text-gray-500" />
                        <span className="text-center break-all text-[9px] leading-tight text-gray-700 dark:text-gray-300">
                          {file.name.length > 8 ? file.name.substring(0, 8) + '...' : file.name}
                        </span>
                        <button
                          onClick={() => removeAttachment(index)}
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white hover:bg-red-600 flex items-center justify-center text-xs shadow-sm"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-3 items-end bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-600 p-2 shadow-sm">
            <div className="flex gap-2">
              <Tooltip title="Images & Videos">
                <label className="inline-flex items-center justify-center w-9 h-9 rounded-xl cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors group">
                  <input 
                    type="file" 
                    accept="image/*,video/*" 
                    multiple 
                    hidden 
                    onChange={handleMediaSelect}
                  />
                  <FiImage className="w-5 h-5 text-gray-500 group-hover:text-blue-500 transition-colors" />
                </label>
              </Tooltip>
              <Tooltip title="Documents & Files">
                <label className="inline-flex items-center justify-center w-9 h-9 rounded-xl cursor-pointer hover:bg-green-50 dark:hover:bg-green-900/30 transition-colors group">
                  <input 
                    type="file" 
                    accept="application/*" 
                    multiple 
                    hidden 
                    onChange={handleFileSelect}
                  />
                  <FiPaperclip className="w-5 h-5 text-gray-500 group-hover:text-green-500 transition-colors" />
                </label>
              </Tooltip>
            </div>
            
            <Input.TextArea
              placeholder="Type a message..."
              autoSize={{ minRows: 1, maxRows: 4 }}
              value={textValue}
              className="flex-1 resize-none border-0 shadow-none bg-transparent"
              style={{ 
                fontSize: '14px',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                backgroundColor: 'transparent',
                boxShadow: 'none'
              }}
              onChange={handleTextChange}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (editTarget) { setEditTarget(null); setTextValue(''); }
                  if (replyTo) setReplyTo(null);
                }
              }}
              onPressEnter={(e) => {
                if (e.shiftKey) {
                  e.preventDefault();
                  setTextValue((prev) => prev + "\n");
                  return;
                }
                e.preventDefault();
                const t = textValue.trim();
                if (!t && tempAttachments.length === 0) return;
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
            
            <Tooltip title={textValue.trim() || tempAttachments.length > 0 ? "Send" : "Record Voice"}>
              <button
                disabled={uploading}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 ${
                  textValue.trim() || tempAttachments.length > 0
                    ? 'bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-md hover:shadow-lg'
                    : 'bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white shadow-md hover:shadow-lg'
                } ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                onClick={async () => {
                  if (textValue.trim() || tempAttachments.length > 0) {
                    await handleSendMessage();
                  } else {
                    setShowRecorder(v => !v);
                  }
                }}
              >
                {uploading ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : textValue.trim() || tempAttachments.length > 0 ? (
                  <FiSend className="w-4 h-4" />
                ) : (
                  <FiMic className="w-4 h-4" />
                )}
              </button>
            </Tooltip>
          </div>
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
        </div>
      )}
    />
  );
}
