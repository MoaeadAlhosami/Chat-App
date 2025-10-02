import { Router } from 'express';
import { requireAuth } from '../middlewares/auth';
import * as ctrl from '../controllers/chatController';
import { validate } from '../middlewares/validate';
import { deleteMessagesSchema, editMessageSchema } from '../controllers/schemas';

const router = Router();

router.get('/:id', requireAuth, (req, res, next) => {
  ctrl.listMessages(req as any, res).catch(next);
});

router.post('/', requireAuth, (req, res, next) => {
  ctrl.sendText(req as any, res).catch(next);
});

router.post('/delivered', requireAuth, (req, res, next) => {
  ctrl.delivered(req, res).catch(next);
});

router.post('/seen', requireAuth, (req, res, next) => {
  ctrl.seen(req, res).catch(next);
});

router.post('/delete', requireAuth, validate(deleteMessagesSchema), (req, res, next) => {
  ctrl.deleteMessages(req as any, res).catch(next);
});

router.post('/edit', requireAuth, validate(editMessageSchema), (req, res, next) => {
  ctrl.editMessage(req as any, res).catch(next);
});

export default router;


