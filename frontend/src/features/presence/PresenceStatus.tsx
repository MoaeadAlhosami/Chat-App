import { Badge, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { RootState } from '../../store';
import { http } from '../../config/http';
import { API } from '../../config/endpoints';

export default function PresenceStatus() {
  const peerId = useSelector((s: RootState) => s.presence.selectedPeerId || '');
  const online = useSelector((s: RootState) => s.presence.onlineUserIds);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['user', peerId],
    queryFn: async () => {
      if (!peerId) return null as any;
      const { data } = await http.get<{ user: { id: string; username: string; lastSeen: number } }>(API.users.get(peerId));
      return data.user;
    },
    enabled: !!peerId,
    refetchInterval: 30000
  });

  if (!peerId) return null;

  const isOnline = online.includes(peerId);
  const loading = isLoading || isFetching;
  const content = isOnline
    ? 'Online now'
    : loading
    ? ''
    : data?.lastSeen
    ? `Last seen: ${new Date(data.lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Last seen: —';

  return (
    <div className="flex items-center gap-1">
      <Badge color={isOnline ? 'green' : 'gray'} />
      {loading && !isOnline ? (
        <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
      ) : (
        <Typography.Text style={{ color: 'inherit' }}>{content}</Typography.Text>
      )}
    </div>
  );
}


