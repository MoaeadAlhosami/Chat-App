import { io, Socket } from 'socket.io-client';
import { getAccessToken } from '../features/auth/tokenStorage';

let socket: Socket | null = null;
const API_BASE = (import.meta as any).env?.VITE_API_BASE || 'http://localhost:4000';

export function getSocket(): Socket {
  if (!socket) {
    socket = io(`${API_BASE}/chat`, {
      auth: {
        token: getAccessToken()
      },
      autoConnect: false,
      transports: ['websocket']
    });
  }
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) {
    // Update auth token before connecting
    const token = getAccessToken();
    if (token) {
      // @ts-ignore
      s.io.opts.auth = { token };
    }
    s.connect();
  }
}

export function disconnectSocket() {
  const s = getSocket();
  if (s.connected) s.disconnect();
}


