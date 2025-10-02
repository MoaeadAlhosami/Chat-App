import { Request, Response } from 'express';
import { ChatService } from '../services/ChatService';
import { AuthRequest } from '../middlewares/auth';

export async function startConversation(req: AuthRequest, res: Response) {
  const { toUserId } = req.body as { toUserId: string };
  const { convId } = await ChatService.startConversation(req.user!.id, toUserId);
  res.status(201).json({ convId });
}

export async function listMessages(req: AuthRequest, res: Response) {
  const convId = req.params.id;
  const userId = req.user!.id;
  const messages = await ChatService.list(convId, userId);
  res.json({ messages });
}

export async function sendText(req: AuthRequest, res: Response) {
  const { toUserId, text, enc, attachments, clientId, createdAt, replyToId } = req.body as { toUserId: string; text?: string; enc?: any; attachments?: any[]; clientId?: string; createdAt?: number; replyToId?: string };
  const msg = await ChatService.sendMessage({ from: req.user!.id, to: toUserId, text, enc, attachments, clientId, createdAt, replyToId });
  res.status(201).json({ message: msg });
}

export async function delivered(req: Request, res: Response) {
  const { messageId } = req.body as { messageId: string };
  const result = await ChatService.delivered(messageId);
  res.json(result);
}

export async function seen(req: Request, res: Response) {
  const { messageId } = req.body as { messageId: string };
  const result = await ChatService.seen(messageId);
  res.json(result);
}

export async function deleteMessages(req: AuthRequest, res: Response) {
  const { messageIds, scope } = req.body as { messageIds: string[]; scope: 'me' | 'both' };
  const r = await ChatService.deleteMessages(req.user!.id, messageIds, scope);
  res.json(r);
}

export async function editMessage(req: AuthRequest, res: Response) {
  const { messageId, text } = req.body as { messageId: string; text: string };
  const r = await ChatService.editMessage(req.user!.id, messageId, text);
  res.json(r);
}


