import { z } from 'zod';

export const registerSchema = z.object({
  username: z.string()
    .min(3).max(24)
    .regex(/^[a-zA-Z0-9_]+$/, 'Only letters, numbers and underscore'),
  password: z.string().min(6).max(128)
});

export const loginSchema = registerSchema;

export const refreshSchema = z.object({
  refreshToken: z.string().min(10)
});

// OTP schemas removed

export const sendMessageSchema = z.object({
  toUserId: z.string().uuid(),
  text: z.string().min(1).optional(),
  attachments: z.array(z.object({ url: z.string(), mime: z.string(), name: z.string().optional(), size: z.number().optional() })).optional(),
  replyToId: z.string().uuid().optional(),
  clientId: z.string().optional(),
  createdAt: z.number().optional()
});

export const deleteMessagesSchema = z.object({
  messageIds: z.array(z.string().min(8)).min(1),
  scope: z.enum(['me', 'both'])
});

export const editMessageSchema = z.object({
  messageId: z.string().min(8),
  text: z.string().min(1).max(4000)
});
