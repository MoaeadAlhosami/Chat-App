import { Router } from 'express';
import { requireAuth } from '../middlewares/auth';
import * as ctrl from '../controllers/chatController';
import { ChatService } from '../services/ChatService';
import { listUserConversations, getLastMessage, getUnreadCount, setLastRead, getOrCreateConversationId } from '../repositories/chatRepo';

const router = Router();

router.post('/', requireAuth, (req, res, next) => {
  ctrl.startConversation(req as any, res).catch(next);
});

router.delete('/:otherUserId', requireAuth, async (req, res, next) => {
  try {
    const a = (req as any).user.id as string;
    const b = req.params.otherUserId;
    const result = await ChatService.deleteConversationByUsers(a, b);
    res.json(result);
  } catch (e) { next(e); }
});

// Hide conversation for current user only (soft delete from sidebar)
router.post('/:otherUserId/hide', requireAuth, async (req, res, next) => {
  try {
    const a = (req as any).user.id as string;
    const b = req.params.otherUserId;
    // Hide conversation from sidebar
    await ChatService.hideConversation(a, b);
    // Hide all messages in conversation for this user
    const result = await ChatService.hideConversationMessages(a, b);
    res.json(result);
  } catch (e) { next(e); }
});

// Unhide messages for current user (restore all messages)
router.post('/:otherUserId/unhide', requireAuth, async (req, res, next) => {
  try {
    const a = (req as any).user.id as string;
    const b = req.params.otherUserId;
    const result = await ChatService.unhideConversationMessages(a, b);
    res.json(result);
  } catch (e) { next(e); }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const userId = (req as any).user.id as string;
    const convs = await listUserConversations(userId);
    const enriched = await Promise.all(convs.map(async (convId) => {
      const last = await getLastMessage(convId);
      const unread = await getUnreadCount(convId, userId);
      return { convId, last, unread };
    }));
    res.json({ conversations: enriched });
  } catch (e) { next(e); }
});

router.post('/last-read', requireAuth, async (req, res, next) => {
  try {
    const userId = (req as any).user.id as string;
    const { convId, toUserId, ts } = req.body as { convId?: string; toUserId?: string; ts?: number };
    const id = convId || (await getOrCreateConversationId(userId, toUserId!));
    await setLastRead(id, userId, ts || Date.now());
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;


