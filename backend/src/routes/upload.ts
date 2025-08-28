import { Router } from 'express';
import { requireAuth } from '../middlewares/auth';
import { upload } from '../middlewares/upload';
import path from 'path';

const router = Router();

router.post('/', requireAuth, upload.single('file'), (req, res) => {
  const file = (req as any).file as Express.Multer.File | undefined;
  if (!file) return res.status(400).json({ error: 'upload_failed' });
  const url = `/uploads/${path.basename(file.path)}`;
  res.status(201).json({ url, mime: file.mimetype, size: file.size, name: file.originalname });
});

export default router;



