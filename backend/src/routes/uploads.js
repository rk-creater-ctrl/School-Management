const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const auth = require('../middleware/auth');
const { authorize } = require('../middleware/auth');
const { isR2Configured, uploadToR2, getObjectFromR2 } = require('../services/r2Storage');

const router = express.Router();
const legacyLocalUploadDir = path.join(__dirname, '..', '..', 'uploads', 'images');
const localUploadDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'uploads', 'images')
  : legacyLocalUploadDir;
const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

// Ensure local directory exists for legacy storage fallback
try {
  fs.mkdirSync(localUploadDir, { recursive: true });
} catch (err) {
  console.warn('Unable to initialize local upload directory:', err.message);
}

// Multer memory storage (keeps buffer in memory for R2 streaming)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }, // 4 MiB limit (within Vercel Functions 4.5 MB cap)
  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname || '').toLowerCase();
    if (!allowedMimeTypes.has(file.mimetype) || !allowedExtensions.has(extension)) {
      return cb(new Error('Only JPG, PNG, WebP, and GIF images are allowed'));
    }
    cb(null, true);
  },
});

function isValidImageMagicBytes(buffer, mimetype) {
  if (!buffer || buffer.length < 12) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return mimetype === 'image/jpeg' || mimetype === 'image/jpg';
  }

  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return mimetype === 'image/png';
  }

  // GIF: 47 49 46 38 ('GIF8')
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return mimetype === 'image/gif';
  }

  // WebP: RIFF .... WEBP
  const isRiff = buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46;
  const isWebp = buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50;
  if (isRiff && isWebp) {
    return mimetype === 'image/webp';
  }

  return false;
}

function generateSafeFilename(originalname) {
  const extension = path.extname(originalname || '').toLowerCase() || '.jpg';
  const randomSuffix = crypto.randomBytes(8).toString('hex');
  return `${Date.now()}-${randomSuffix}${extension}`;
}

async function handleImageUpload(req, res) {
  upload.single('image')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Image upload failed' });
    }
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Image file is required' });
    }

    if (!isValidImageMagicBytes(req.file.buffer, req.file.mimetype)) {
      return res.status(400).json({ error: 'File contents do not match a valid image format (JPEG, PNG, WebP, GIF).' });
    }

    const filename = generateSafeFilename(req.file.originalname);
    const r2Key = `images/${filename}`;

    try {
      if (isR2Configured()) {
        await uploadToR2({
          key: r2Key,
          buffer: req.file.buffer,
          contentType: req.file.mimetype,
          metadata: {
            uploadedBy: req.user?._id ? String(req.user._id) : 'anonymous',
            originalName: encodeURIComponent(req.file.originalname || ''),
          },
        });
      } else {
        // Fallback to local disk if R2 is not configured
        await fs.promises.mkdir(localUploadDir, { recursive: true });
        const localPath = path.join(localUploadDir, filename);
        await fs.promises.writeFile(localPath, req.file.buffer);
      }

      res.status(201).json({
        fileName: filename,
        fileUrl: `/uploads/images/${filename}`,
        mimeType: req.file.mimetype,
        size: req.file.size,
      });
    } catch (uploadError) {
      console.error('Upload processing error:', uploadError);
      res.status(500).json({ error: 'Failed to save image. Please try again.' });
    }
  });
}

/**
 * Serves an uploaded image.
 * First checks local disk (for legacy uploaded files),
 * then checks Cloudflare R2 bucket.
 */
async function serveImage(req, res) {
  const filename = path.basename(req.params.filename || '');
  if (!filename || filename.includes('..')) {
    return res.status(400).json({ error: 'Invalid file name' });
  }

  // 1. Check local disk first (for legacy or tmp files)
  const localPath = path.join(localUploadDir, filename);
  if (fs.existsSync(localPath)) {
    return res.sendFile(localPath);
  }
  if (legacyLocalUploadDir !== localUploadDir) {
    const legacyPath = path.join(legacyLocalUploadDir, filename);
    if (fs.existsSync(legacyPath)) {
      return res.sendFile(legacyPath);
    }
  }

  // 2. Fetch from Cloudflare R2
  if (isR2Configured()) {
    try {
      const r2Key = `images/${filename}`;
      const object = await getObjectFromR2(r2Key);

      res.setHeader('Content-Type', object.contentType);
      if (object.contentLength) {
        res.setHeader('Content-Length', object.contentLength);
      }
      if (object.etag) {
        res.setHeader('ETag', object.etag);
      }
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');

      return object.stream.pipe(res);
    } catch (r2Error) {
      if (r2Error.name === 'NoSuchKey' || r2Error.$metadata?.httpStatusCode === 404) {
        return res.status(404).json({ error: 'Image not found' });
      }
      console.error('Error fetching image from R2:', r2Error);
      return res.status(500).json({ error: 'Unable to retrieve image' });
    }
  }

  return res.status(404).json({ error: 'Image not found' });
}

// Protected upload endpoints
router.post('/image', auth, authorize('superadmin'), handleImageUpload);
router.post('/profile-photo', auth, handleImageUpload);

module.exports = router;
module.exports.serveImage = serveImage;
