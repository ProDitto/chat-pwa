import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, optionalAuth } from '../middleware/auth.js';
import { pool } from '../database/init.js';

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = process.env.UPLOAD_DIR || 'uploads';
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  // Only allow images
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 2 * 1024 * 1024 // 2MB default
  }
});

// Upload profile picture
router.post('/profile-picture', authenticateToken, upload.single('profilePicture'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "no_file",
          title: "No File",
          detail: "Profile picture file is required"
        }]
      });
    }

    // Update user's profile picture URL
    const mediaUrl = `/api/media/${req.file.filename}`;
    
    await pool.query(
      'UPDATE users SET profile_picture_url = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [mediaUrl, req.user.id]
    );

    res.json({
      data: {
        url: mediaUrl,
        filename: req.file.filename
      }
    });
  } catch (error) {
    // Clean up uploaded file if database update fails
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error('Failed to clean up uploaded file:', unlinkError);
      }
    }
    next(error);
  }
});

// Serve media files (authenticated)
router.get('/:filename', optionalAuth, async (req, res, next) => {
  try {
    const { filename } = req.params;
    
    // Validate filename to prevent directory traversal
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_filename",
          title: "Invalid Filename",
          detail: "Invalid filename"
        }]
      });
    }

    const uploadDir = process.env.UPLOAD_DIR || 'uploads';
    const filePath = path.join(uploadDir, filename);

    try {
      await fs.access(filePath);
    } catch (error) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "file_not_found",
          title: "File Not Found",
          detail: "Media file not found"
        }]
      });
    }

    // For now, allow public access to media files
    // In production, you might want to restrict access based on user permissions
    
    res.sendFile(path.resolve(filePath));
  } catch (error) {
    next(error);
  }
});

// Delete media file
router.delete('/:filename', authenticateToken, async (req, res, next) => {
  try {
    const { filename } = req.params;

    // Validate filename
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_filename",
          title: "Invalid Filename",
          detail: "Invalid filename"
        }]
      });
    }

    // Check if user owns this media (profile picture)
    const userResult = await pool.query(
      'SELECT profile_picture_url FROM users WHERE id = $1',
      [req.user.id]
    );

    if (userResult.rows.length === 0 || !userResult.rows[0].profile_picture_url.includes(filename)) {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "not_owner",
          title: "Not Owner",
          detail: "You don't own this media file"
        }]
      });
    }

    // Delete file
    const uploadDir = process.env.UPLOAD_DIR || 'uploads';
    const filePath = path.join(uploadDir, filename);

    try {
      await fs.unlink(filePath);
    } catch (error) {
      console.error('Failed to delete file:', error);
    }

    // Clear user's profile picture URL
    await pool.query(
      'UPDATE users SET profile_picture_url = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [req.user.id]
    );

    res.json({
      data: {
        message: 'Media file deleted successfully'
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;