import { Namespace } from 'socket.io';

let nspRef: Namespace | null = null;

export function attachTypingNamespace(nsp: Namespace) {
  nspRef = nsp;
}

export function emitPresenceTyping(convId: string, userId: string) {
  const nsp = nspRef;
  if (!nsp) return;
  nsp.emit('presence:typing', { convId, userId });
}


