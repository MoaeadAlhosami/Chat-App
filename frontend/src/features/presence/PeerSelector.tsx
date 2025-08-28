import { Select } from 'antd';
import { useDispatch, useSelector } from 'react-redux';
import { useQueries } from '@tanstack/react-query';
import { http } from '../../config/http';
import { API } from '../../config/endpoints';
import type { RootState } from '../../store';
import { setPeerId } from './presenceSlice';

type Props = { meId: string };

export default function PeerSelector({ meId }: Props) {
  const dispatch = useDispatch();
  const onlineIds = useSelector((s: RootState) => s.presence.onlineUserIds);
  const selected = useSelector((s: RootState) => s.presence.selectedPeerId || '');

  const peerIds = onlineIds.filter((id) => id !== meId);

  const results = useQueries({
    queries: peerIds.map((id) => ({
      queryKey: ['user', id],
      queryFn: async () => {
        const { data } = await http.get<{ user: { id: string; username: string; lastSeen: number } }>(API.users.get(id));
        return data.user;
      }
    }))
  });

  const options = results.map((r, idx) => {
    const u = r.data || { id: peerIds[idx], username: peerIds[idx].slice(0, 6), lastSeen: Date.now() };
    const last = new Date(u.lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return { value: u.id, label: `${u.username} · ${u.id === selected ? 'chatting' : 'last: ' + last}` };
  });

  if (options.length === 0) return null;

  return (
    <Select
      style={{ minWidth: 220 }}
      placeholder="Choose peer"
      value={selected || undefined}
      options={options}
      onChange={(v) => dispatch(setPeerId(v))}
      showSearch
      optionFilterProp="label"
      size="middle"
    />
  );
}



