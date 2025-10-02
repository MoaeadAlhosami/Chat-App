import { http } from '../../config/http';
import { API } from '../../config/endpoints';
import { generateKeyPair, deriveAesKey } from './crypto';

const peerKeyCache: Map<string, JsonWebKey> = new Map();
const derivedKeyCache: Map<string, CryptoKey> = new Map();

export async function ensureOwnKeypair(): Promise<{ pub: JsonWebKey; priv: JsonWebKey }> {
  const privRaw = localStorage.getItem('e2ee_priv');
  const pubRaw = localStorage.getItem('e2ee_pub');
  if (privRaw && pubRaw) {
    return { pub: JSON.parse(pubRaw), priv: JSON.parse(privRaw) };
  }
  const { publicKeyJwk, privateKeyJwk } = await generateKeyPair();
  localStorage.setItem('e2ee_priv', JSON.stringify(privateKeyJwk));
  localStorage.setItem('e2ee_pub', JSON.stringify(publicKeyJwk));
  return { pub: publicKeyJwk, priv: privateKeyJwk };
}

export async function uploadOwnPublicKey(): Promise<void> {
  const pubRaw = localStorage.getItem('e2ee_pub');
  if (!pubRaw) return;
  try { await http.post(API.users.setPublicKey, { publicKeyPem: pubRaw }); } catch {}
}

export async function getPeerPublicKey(peerId: string): Promise<JsonWebKey | null> {
  if (!peerId) return null;
  if (peerKeyCache.has(peerId)) return peerKeyCache.get(peerId)!;
  const cached = localStorage.getItem(`e2ee_peer_${peerId}`);
  if (cached) {
    try { const jwk = JSON.parse(cached); peerKeyCache.set(peerId, jwk); return jwk; } catch {}
  }
  try {
    const { data } = await http.get<{ publicKeyPem: string }>(API.users.getPublicKey(peerId));
    const jwk = JSON.parse(data.publicKeyPem);
    peerKeyCache.set(peerId, jwk);
    localStorage.setItem(`e2ee_peer_${peerId}`, data.publicKeyPem);
    return jwk;
  } catch {
    return null;
  }
}

export async function getDerivedKeyForPeer(peerId: string): Promise<CryptoKey | null> {
  if (!peerId) return null;
  if (derivedKeyCache.has(peerId)) return derivedKeyCache.get(peerId)!;
  const own = await ensureOwnKeypair();
  const peerPub = await getPeerPublicKey(peerId);
  if (!peerPub) return null;
  const key = await deriveAesKey(own.priv, peerPub);
  derivedKeyCache.set(peerId, key);
  return key;
}


