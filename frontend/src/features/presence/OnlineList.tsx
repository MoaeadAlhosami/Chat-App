import { List, Input, Badge } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useQueries } from '@tanstack/react-query';
import type { RootState } from '../../store';
import { http } from '../../config/http';
import { API } from '../../config/endpoints';
import { setPeerId } from './presenceSlice';
import { useQuery } from '@tanstack/react-query';

export default function OnlineList({ meId }: { meId: string }) {
  const dispatch = useDispatch();
  const [q, setQ] = useState('');
  const { onlineUserIds, selectedPeerId } = useSelector((s: RootState) => s.presence);
  const peers = useMemo(() => onlineUserIds.filter((id) => id !== meId), [onlineUserIds, meId]);

  // Fetch all users once to include offline
  const allUsersQuery = useQueries({
    queries: [
      {
        queryKey: ['users','all'],
        queryFn: async () => (await http.get<{ users: Array<{ id: string; username: string; lastSeen: number }> }>(API.users.list)).data.users
      }
    ]
  })[0];

  const convList = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => (await http.get<{ conversations: Array<{ convId: string; last: any; unread: number }> }>(API.conversations.list)).data.conversations,
    refetchInterval: 15000
  });

  // تحديث فوري بعد ضبط آخر قراءة
  useEffect(() => {
    const handler = (_e: Event) => { convList.refetch(); };
    window.addEventListener('conv-last-read', handler as EventListener);
    return () => window.removeEventListener('conv-last-read', handler as EventListener);
  }, [convList]);

  const results = useQueries({
    queries: peers.map((id) => ({
      queryKey: ['user', id],
      queryFn: async () => (await http.get<{ user: { id: string; username: string; lastSeen: number } }>(API.users.get(id))).data.user
    }))
  });

  const onlineUsers = (results.map((r, i) => r.data || { id: peers[i], username: peers[i].slice(0, 6), lastSeen: Date.now() }))
    .filter((u) => u.username.toLowerCase().includes(q.toLowerCase()));

  const offlineUsers = (allUsersQuery.data || [])
    .filter((u) => u.id !== meId && !onlineUserIds.includes(u.id))
    .filter((u) => u.username.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="flex flex-col gap-2 h-full">
      <Input placeholder="Search" size="middle" value={q} onChange={(e) => setQ(e.target.value)} />
      <List
        bordered
        size="small"
        dataSource={[...onlineUsers, ...offlineUsers]}
        renderItem={(u) => (
          <List.Item
            className={"cursor-pointer " + (u.id === selectedPeerId ? 'bg-primary/10' : '')}
            onClick={() => dispatch(setPeerId(u.id))}
          >
            <div className="flex items-center justify-between w-full">
              <div className="flex flex-col">
                <span>{u.username}</span>
                <span className="text-[10px] opacity-70 max-w-[160px] truncate">
                  {convList.data?.find((c) => c.convId.includes(u.id))?.last?.text || ''}
                </span>
              </div>
              <Badge color={onlineUserIds.includes(u.id) ? 'green' : 'gray'} />
              {(() => {
                const c = convList.data?.find((c) => c.convId.includes(u.id));
                return c?.unread ? <span className="text-xs bg-primary/20 px-2 rounded-full">{c.unread}</span> : null;
              })()}
            </div>
          </List.Item>
        )}
      />
    </div>
  );
}


