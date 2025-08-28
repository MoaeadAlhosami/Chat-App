import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import { http } from '../../config/http';
import { API } from '../../config/endpoints';
import { connectSocket, getSocket, disconnectSocket } from '../../utils/socket';
import { setOnlineIds, userOffline, userOnline, setPeerId } from './presenceSlice';

export function usePresence() {
  const dispatch = useDispatch();

  useQuery({
    queryKey: ['users','online'],
    queryFn: async () => {
      const { data } = await http.get<{ userIds: string[] }>(API.users.online);
      dispatch(setOnlineIds(data.userIds));
      // لا تغيّر الاختيار إذا كان محفوظاً
      const saved = window.localStorage.getItem('peer_id');
      if (!saved) {
        const me = window.localStorage.getItem('me_id');
        const pick = (data.userIds || []).find((id) => id !== me) || null;
        if (pick) dispatch(setPeerId(pick));
      } else {
        dispatch(setPeerId(saved));
      }
      return data.userIds;
    }
  });

  useEffect(() => {
    connectSocket();
    const s = getSocket();
    const onOnline = (p: { userId: string }) => dispatch(userOnline(p.userId));
    const onOffline = (p: { userId: string }) => dispatch(userOffline(p.userId));
    // typing event passthrough; UI components can subscribe to Redux or local state as needed
    s.on('presence:typing', () => {});
    // re-auth on connect using latest token (ts-ignore for manager auth typing)
    // @ts-ignore
    s.io.opts.auth = { token: (window.localStorage.getItem('access_token') || '') };
    s.on('presence:online', onOnline);
    s.on('presence:offline', onOffline);
    return () => {
      s.off('presence:online', onOnline);
      s.off('presence:offline', onOffline);
      disconnectSocket();
    };
  }, [dispatch]);
}


