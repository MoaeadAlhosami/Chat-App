export type Message = {
  id: string;
  convId: string;
  from: string;
  to: string;
  text?: string; // plaintext (legacy)
  enc?: {
    v: number; // version
    alg: 'AES-GCM';
    iv: string; // base64
    ct: string; // base64 ciphertext
    aad?: string; // optional associated data
  };
  attachments?: unknown;
  replyToId?: string;
  createdAt: number;
  deliveredAt?: number;
  seenAt?: number;
  // Deletion flags: per-participant soft-delete timestamps
  // If set for a side, that participant should see a tombstone instead of content
  deletedForFrom?: number;
  deletedForTo?: number;
  // Who initiated the deletion last (user id)
  deletedBy?: string;
  // Edit flag
  editedAt?: number;
};


