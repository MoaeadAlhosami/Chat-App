export type User = {
  id: string;
  username: string;
  email?: string;
  avatarUrl?: string;
  emailVerified?: boolean;
  publicKeyPem?: string; // User's ECDH public key (PEM or raw base64)
  passwordHash: string;
  createdAt: number;
  lastSeen: number;
};
