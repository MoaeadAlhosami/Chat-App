import { Router } from 'express';
import { requireAuth } from '../middlewares/auth';
import { upload } from '../middlewares/upload';
import path from 'path';

const router = Router();

router.post('/', requireAuth, upload.single('file'), (req, res, next) => {
  try {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) return res.status(400).json({ error: 'upload_failed', message: 'No file provided' });
    const url = `/uploads/${path.basename(file.path)}`;
    res.status(201).json({ url, mime: file.mimetype, size: file.size, name: file.originalname });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'upload_failed', message: 'Internal server error' });
  }
});

// Handle multer errors
router.use((error: any, req: any, res: any, next: any) => {
  if (error instanceof require('multer').MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'file_too_large', message: 'File size exceeds 50MB limit' });
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'invalid_file_type', message: 'File type not allowed' });
    }
  }
  console.error('Upload middleware error:', error);
  res.status(500).json({ error: 'upload_failed', message: 'Upload failed' });
});

export default router;



