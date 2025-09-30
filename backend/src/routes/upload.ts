import { Router } from 'express';
import { requireAuth } from '../middlewares/auth';
import { upload } from '../middlewares/upload';
import path from 'path';
import iconv from 'iconv-lite';

const router = Router();

router.post('/', requireAuth, upload.single('file'), (req, res, next) => {
  try {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) return res.status(400).json({ error: 'upload_failed', message: 'No file provided' });
    

    
    const url = `/uploads/${path.basename(file.path)}`;
    
        // Fix encoding issue using direct Buffer conversion
    let finalName = file.originalname;
    
    // Check if the filename contains corruption indicators
    if (file.originalname.includes('Ø') || file.originalname.includes('Ù') || file.originalname.includes('Û')) {
      try {
        // Convert from Latin1 to UTF-8 using Buffer
        const fixed = Buffer.from(file.originalname, 'latin1').toString('utf8');
        if (fixed && !fixed.includes('Ø') && !fixed.includes('Ù') && !fixed.includes('Û')) {
          finalName = fixed;
          console.log('Fixed filename using Buffer conversion:', finalName);
        } else {
          console.log('Buffer conversion failed, using original');
        }
      } catch (e) {
        console.log('Buffer conversion error:', (e as Error).message);
      }
    }

    
    res.status(201).json({ url, mime: file.mimetype, size: file.size, name: finalName });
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



