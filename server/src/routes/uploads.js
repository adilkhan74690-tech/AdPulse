import { Router } from 'express';
import multer from 'multer';
import { requireApiAuth } from '../middleware/auth.js';
import { uploadReferenceImage } from '../services/storageService.js';

const router = Router();

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Only JPEG, PNG, and WebP product images are supported.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

/**
 * POST /api/uploads/image
 * Uploads an optional product reference image directly to object storage
 * and returns a hosted URL to attach to POST /api/generations.
 */
router.post('/image', requireApiAuth, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please provide an image file in the "image" field.' });
    }

    const uploaded = await uploadReferenceImage({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      userId: req.userId,
    });

    return res.status(201).json({
      url: uploaded.url,
      bytes: uploaded.bytes,
      provider: uploaded.provider,
    });
  } catch (err) {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Image must be 8 MB or smaller.' });
    }
    return next(err);
  }
});

export default router;
