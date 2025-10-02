import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import { http } from '../../config/http';
import { API } from '../../config/endpoints';
import type { RootState } from '../../store';
import { setPeerId } from '../../features/presence/presenceSlice';
import { FiSearch, FiLogOut, FiSun, FiMoon, FiGlobe, FiUsers } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

type Conversation = { convId: string; last?: any; unread?: number };
type User = { id: string; username: string; avatarUrl?: string };

export default function ConversationsList({ meId }: { meId: string }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { onlineUserIds, selectedPeerId } = useSelector((s: RootState) => s.presence);
  const [q, setQ] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('me_id');
    navigate('/login');
  };

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'ar' : 'en';
    i18n.changeLanguage(newLang);
  };

  const convs = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => (await http.get<{ conversations: Conversation[] }>(API.conversations.list)).data.conversations,
    staleTime: 10000,
    refetchInterval: 30000
  });

  const users = useQuery({
    queryKey: ['users','all-basic'],
    queryFn: async () => (await http.get<{ users: User[] }>(API.users.list)).data.users,
    staleTime: 60000
  });

  const rows = useMemo(() => {
    const map = new Map<string, { user: User; conv?: Conversation }>();
    (users.data || []).forEach(u => { if (u.id !== meId) map.set(u.id, { user: u }); });
    (convs.data || []).forEach(c => {
      const ids = c.convId.split(':').slice(1);
      const peerId = ids.find((x) => x !== meId) || ids[0];
      const entry = map.get(peerId);
      if (entry) entry.conv = c; else map.set(peerId, { user: { id: peerId, username: peerId.slice(0,6) }, conv: c });
    });
    const arr = Array.from(map.values()).map(({ user, conv }) => ({
      peerId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      unread: conv?.unread || 0,
      lastText: conv?.last?.text || '',
      lastTs: conv?.last?.createdAt || 0
    }));
    return arr
      .filter(r => r.username.toLowerCase().includes(q.toLowerCase()))
      .sort((a,b) => (b.lastTs||0) - (a.lastTs||0));
  }, [users.data, convs.data, q, meId]);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700">
      {/* Header with online count */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Chats</h1>
          <div className="flex items-center gap-1 px-2 py-1 bg-green-100 dark:bg-green-900/30 rounded-full">
            <FiUsers className="w-3 h-3 text-green-600 dark:text-green-400" />
            <span className="text-xs font-medium text-green-700 dark:text-green-300">
              {onlineUserIds.length}
            </span>
          </div>
        </div>
        
        {/* Search */}
        <div className="relative">
          <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="w-full pl-10 pr-4 py-2 text-sm bg-gray-100 dark:bg-gray-700 border-0 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 placeholder-gray-500 dark:placeholder-gray-400"
            placeholder="Search conversations..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      {/* Conversations */}
      <div className="flex-1 overflow-auto">
        {rows.map((r) => (
          <button
            key={r.peerId}
            onClick={() => dispatch(setPeerId(r.peerId))}
            className={`w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border-b border-gray-100 dark:border-gray-700 ${
              selectedPeerId === r.peerId ? 'bg-blue-50 dark:bg-blue-900/20 border-l-4 border-l-blue-500' : ''
            }`}
          >
            <div className="relative">
              {r.avatarUrl ? (
                <img 
                  src={r.avatarUrl} 
                  alt={r.username}
                  className="w-12 h-12 rounded-full object-cover shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-white flex items-center justify-center text-sm font-semibold shadow-sm">
                  {r.username.slice(0,1).toUpperCase()}
                </div>
              )}
              <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-800 ${
                onlineUserIds.includes(r.peerId) ? 'bg-green-500' : 'bg-gray-400'
              }`}></div>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="truncate font-medium text-gray-900 dark:text-gray-100">{r.username}</span>
                {r.unread > 0 && (
                  <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full bg-blue-500 text-white font-medium min-w-[18px] text-center">
                    {r.unread > 99 ? '99+' : r.unread}
                  </span>
                )}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                {r.lastText || (r.lastTs ? '📎 Attachment' : 'No messages yet')}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Bottom controls */}
      <div className="p-4 border-t border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="w-8 h-8 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center transition-colors"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <FiSun className="w-4 h-4 text-yellow-500" />
              ) : (
                <FiMoon className="w-4 h-4 text-gray-600" />
              )}
            </button>
            <button
              onClick={toggleLanguage}
              className="w-8 h-8 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center transition-colors"
              title="Switch language"
            >
              <FiGlobe className="w-4 h-4 text-gray-600 dark:text-gray-400" />
            </button>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
          >
            <FiLogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}


