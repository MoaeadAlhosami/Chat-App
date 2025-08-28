import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env';

const router = Router();

// GET /download/:file?name=OriginalName.ext
router.get('/:file', (req, res) => {
  const param = String(req.params.file || '');
  const safeBase = path.basename(param);
  const abs = path.resolve(env.fileStorageLocalDir, safeBase);

  if (!fs.existsSync(abs)) {
    return res.status(404).json({ error: 'file_not_found' });
  }

  const downloadName = typeof req.query.name === 'string' && req.query.name.trim().length > 0
    ? req.query.name
    : safeBase;

  res.download(abs, downloadName);
});

export default router;


