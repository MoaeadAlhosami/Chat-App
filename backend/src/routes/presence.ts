import { Router } from 'express';
import { requireAuth } from '../middlewares/auth';
import { setTyping } from '../repositories/typingRepo';
import { emitPresenceTyping } from '../sockets/typing';

const router = Router();

router.post('/typing', requireAuth, async (req, res, next) => {
  try {
    const { convId } = req.body as { convId: string };
    const userId = (req as any).user.id as string;
    await setTyping(convId, userId, 5);
    emitPresenceTyping(convId, userId);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;


