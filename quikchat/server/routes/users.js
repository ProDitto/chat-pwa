import express from 'express';
import { pool } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get current user profile
router.get('/me', authenticateToken, async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, username, email, profile_picture_url, created_at FROM users WHERE id = $1',
      [req.user.id]
    );

    res.json({
      data: {
        user: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Update profile
router.put('/me', authenticateToken, async (req, res, next) => {
  try {
    const { username, email } = req.body;
    const userId = req.user.id;

    // Validation
    if (username && username.length > 50) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_username",
          title: "Invalid Username",
          detail: "Username must be 50 characters or fewer"
        }]
      });
    }

    // Build update query dynamically
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (username) {
      updates.push(`username = $${paramCount++}`);
      values.push(username);
    }

    if (email) {
      updates.push(`email = $${paramCount++}`);
      values.push(email);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "no_updates",
          title: "No Updates",
          detail: "No fields to update"
        }]
      });
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(userId);

    const query = `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING id, username, email, profile_picture_url, created_at`;

    const result = await pool.query(query, values);

    res.json({
      data: {
        user: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Search users
router.get('/search', authenticateToken, async (req, res, next) => {
  try {
    const { q } = req.query;

    if (!q || q.length < 2) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_query",
          title: "Invalid Query",
          detail: "Search query must be at least 2 characters"
        }]
      });
    }

    const result = await pool.query(
      `SELECT id, username, email, profile_picture_url FROM users 
       WHERE (username ILIKE $1 OR email ILIKE $1) AND id != $2 
       LIMIT 20`,
      [`%${q}%`, req.user.id]
    );

    res.json({
      data: {
        users: result.rows
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;