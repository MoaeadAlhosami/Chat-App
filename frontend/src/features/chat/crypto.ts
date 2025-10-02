// Simple E2EE helpers using Web Crypto

export async function generateKeyPair(): Promise<{ publicKeyJwk: JsonWebKey; privateKeyJwk: JsonWebKey }> {
  const keyPair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  return { publicKeyJwk, privateKeyJwk };
}

export async function deriveAesKey(myPrivateJwk: JsonWebKey, peerPublicJwk: JsonWebKey): Promise<CryptoKey> {
  const myPriv = await crypto.subtle.importKey('jwk', myPrivateJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
  const peerPub = await crypto.subtle.importKey('jwk', peerPublicJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPub },
    myPriv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  return aesKey;
}

export async function encryptText(aesKey: CryptoKey, plain: string): Promise<{ ivB64: string; ctB64: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder().encode(plain);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc);
  return { ivB64: toB64(iv), ctB64: toB64(new Uint8Array(ct)) };
}

export async function decryptText(aesKey: CryptoKey, ivB64: string, ctB64: string): Promise<string> {
  const iv = fromB64(ivB64);
  const ct = fromB64(ctB64);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ct);
  return new TextDecoder().decode(pt);
}

export function toB64(arr: Uint8Array): string {
  let s = '';
  arr.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const arr = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) arr[i] = s.charCodeAt(i);
  return arr;
}

export function randomBytes(length: number): Uint8Array {
  const b = new Uint8Array(length);
  crypto.getRandomValues(b);
  return b;
}

export async function importAesKey(raw: Uint8Array): Promise<CryptoKey> {
  return await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(aesKey: CryptoKey, data: ArrayBuffer): Promise<{ ivB64: string; ct: ArrayBuffer }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, data);
  return { ivB64: toB64(iv), ct };
}

export async function decryptBytes(aesKey: CryptoKey, ivB64: string, data: ArrayBuffer): Promise<ArrayBuffer> {
  const iv = fromB64(ivB64);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, data);
  return pt;
}


