import express from 'express';
import { pool } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get events for user
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const { after, limit = 50 } = req.query;

    let query = `
      SELECT * FROM events 
      WHERE user_id = $1
    `;
    
    const params = [req.user.id];
    let paramCount = 2;

    if (after) {
      query += ` AND server_timestamp > (SELECT server_timestamp FROM events WHERE id = $${paramCount})`;
      params.push(after);
      paramCount++;
    }

    query += ` ORDER BY server_timestamp DESC LIMIT $${paramCount}`;
    params.push(Math.min(parseInt(limit), 100));

    const result = await pool.query(query, params);

    res.json({
      data: {
        events: result.rows.reverse() // Return in chronological order
      }
    });
  } catch (error) {
    next(error);
  }
});

// Mark events as read (delete them)
router.delete('/', authenticateToken, async (req, res, next) => {
  try {
    const { eventIds } = req.body;

    if (!eventIds || !Array.isArray(eventIds)) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_event_ids",
          title: "Invalid Event IDs",
          detail: "Event IDs array is required"
        }]
      });
    }

    // Delete events belonging to the user
    await pool.query(
      'DELETE FROM events WHERE id = ANY($1) AND user_id = $2',
      [eventIds, req.user.id]
    );

    res.json({
      data: {
        message: 'Events deleted successfully'
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;