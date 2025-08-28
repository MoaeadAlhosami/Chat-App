import { Router } from 'express';
import { getOnlineUserIds } from '../repositories/presenceRepo';
import { requireAuth } from '../middlewares/auth';
import { getUserById, listUsersMinimal } from '../repositories/userRepo';

const router = Router();

router.get('/online', requireAuth, async (req, res) => {
  const ids = await getOnlineUserIds();
  res.json({ userIds: ids });
});

export default router;
router.get('/:id', requireAuth, async (req, res) => {
  const user = await getUserById(req.params.id);
  if (!user) return res.status(404).json({ error: 'not_found' });
  res.json({ user: { id: user.id, username: user.username, lastSeen: user.lastSeen } });
});

router.get('/', requireAuth, async (req, res) => {
  const users = await listUsersMinimal();
  res.json({ users });
});


