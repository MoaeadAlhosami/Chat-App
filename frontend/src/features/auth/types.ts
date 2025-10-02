export type User = { id: string; username: string; email?: string; avatarUrl?: string; createdAt: number; lastSeen: number };
export type Tokens = { accessToken: string; refreshToken: string };
export type AuthResponse = { user: User; tokens: Tokens };
