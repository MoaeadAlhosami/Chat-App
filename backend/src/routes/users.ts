import { Router } from 'express';
import { getOnlineUserIds } from '../repositories/presenceRepo';
import { requireAuth } from '../middlewares/auth';
import { getUserById, listUsersMinimal } from '../repositories/userRepo';
import * as usersCtrl from '../controllers/usersController';

const router = Router();

router.get('/online', requireAuth, async (req, res) => {
  const ids = await getOnlineUserIds();
  res.json({ userIds: ids });
});

router.get('/me', requireAuth, (req, res, next) => {
  usersCtrl.meProfile(req as any, res);
});

router.post('/me', requireAuth, (req, res, next) => {
  usersCtrl.updateProfile(req as any, res);
});

router.post('/me/change-password', requireAuth, (req, res, next) => {
  usersCtrl.changePassword(req as any, res);
});

router.delete('/me', requireAuth, (req, res, next) => {
  usersCtrl.deleteAccount(req as any, res);
});

// Public key management for E2EE
router.post('/me/public-key', requireAuth, (req, res, next) => {
  usersCtrl.setPublicKey(req as any, res);
});

router.get('/:id/public-key', requireAuth, (req, res, next) => {
  usersCtrl.getPublicKey(req as any, res);
});

export default router;
router.get('/:id', requireAuth, async (req, res) => {
  const user = await getUserById(req.params.id);
  if (!user) return res.status(404).json({ error: 'not_found' });
  res.json({ user: { id: user.id, username: user.username, avatarUrl: user.avatarUrl, lastSeen: user.lastSeen } });
});

router.get('/', requireAuth, async (req, res) => {
  const users = await listUsersMinimal();
  res.json({ users });
});


