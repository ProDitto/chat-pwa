import express from 'express';
import { pool } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';
import { createEvent } from '../utils/events.js';

const router = express.Router();

// Get friends list
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT 
        f.id,
        f.status,
        f.created_at,
        CASE 
          WHEN f.requester_id = $1 THEN u2.id
          ELSE u1.id
        END as friend_id,
        CASE 
          WHEN f.requester_id = $1 THEN u2.username
          ELSE u1.username
        END as friend_username,
        CASE 
          WHEN f.requester_id = $1 THEN u2.email
          ELSE u1.email
        END as friend_email,
        CASE 
          WHEN f.requester_id = $1 THEN u2.profile_picture_url
          ELSE u1.profile_picture_url
        END as friend_profile_picture_url,
        f.requester_id = $1 as is_requester
      FROM friends f
      JOIN users u1 ON f.requester_id = u1.id
      JOIN users u2 ON f.addressee_id = u2.id
      WHERE (f.requester_id = $1 OR f.addressee_id = $1)
      ORDER BY f.created_at DESC
    `, [req.user.id]);

    res.json({
      data: {
        friends: result.rows
      }
    });
  } catch (error) {
    next(error);
  }
});

// Send friend request
router.post('/requests', authenticateToken, async (req, res, next) => {
  try {
    const { addresseeId } = req.body;

    if (!addresseeId) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_addressee",
          title: "Missing Addressee",
          detail: "Addressee ID is required"
        }]
      });
    }

    if (addresseeId === req.user.id) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "self_friend_request",
          title: "Invalid Friend Request",
          detail: "Cannot send friend request to yourself"
        }]
      });
    }

    // Check if addressee exists
    const addresseeResult = await pool.query('SELECT id FROM users WHERE id = $1', [addresseeId]);
    if (addresseeResult.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "user_not_found",
          title: "User Not Found",
          detail: "Target user not found"
        }]
      });
    }

    // Check if friend request already exists
    const existingResult = await pool.query(
      'SELECT id, status FROM friends WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)',
      [req.user.id, addresseeId]
    );

    if (existingResult.rows.length > 0) {
      const existing = existingResult.rows[0];
      if (existing.status === 'accepted') {
        return res.status(400).json({
          errors: [{
            status: "400",
            code: "already_friends",
            title: "Already Friends",
            detail: "You are already friends with this user"
          }]
        });
      } else if (existing.status === 'pending') {
        return res.status(400).json({
          errors: [{
            status: "400",
            code: "request_exists",
            title: "Request Exists",
            detail: "Friend request already exists"
          }]
        });
      }
    }

    // Create friend request
    const result = await pool.query(
      'INSERT INTO friends (requester_id, addressee_id, status) VALUES ($1, $2, $3) RETURNING *',
      [req.user.id, addresseeId, 'pending']
    );

    // Create event for addressee
    await createEvent(addresseeId, 'friend_request_received', {
      requesterId: req.user.id,
      requesterUsername: req.user.username,
      friendRequestId: result.rows[0].id
    });

    res.status(201).json({
      data: {
        friendRequest: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Accept/reject friend request
router.put('/requests/:requestId', authenticateToken, async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { action } = req.body; // 'accept' or 'reject'

    if (!action || !['accept', 'reject'].includes(action)) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_action",
          title: "Invalid Action",
          detail: "Action must be 'accept' or 'reject'"
        }]
      });
    }

    // Get friend request
    const requestResult = await pool.query(
      'SELECT * FROM friends WHERE id = $1 AND addressee_id = $2 AND status = $3',
      [requestId, req.user.id, 'pending']
    );

    if (requestResult.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "request_not_found",
          title: "Request Not Found",
          detail: "Friend request not found or not pending"
        }]
      });
    }

    const friendRequest = requestResult.rows[0];

    let newStatus;
    if (action === 'accept') {
      newStatus = 'accepted';
    } else {
      // For reject, we delete the request
      await pool.query('DELETE FROM friends WHERE id = $1', [requestId]);
      
      // Create event for requester
      await createEvent(friendRequest.requester_id, 'friend_request_rejected', {
        addresseeId: req.user.id,
        addresseeUsername: req.user.username
      });

      return res.json({
        data: {
          message: 'Friend request rejected'
        }
      });
    }

    // Update status to accepted
    const result = await pool.query(
      'UPDATE friends SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [newStatus, requestId]
    );

    // Create event for requester
    await createEvent(friendRequest.requester_id, 'friend_request_accepted', {
      addresseeId: req.user.id,
      addresseeUsername: req.user.username
    });

    res.json({
      data: {
        friendRequest: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Remove friend
router.delete('/:friendId', authenticateToken, async (req, res, next) => {
  try {
    const { friendId } = req.params;

    // Delete friendship
    const result = await pool.query(
      'DELETE FROM friends WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)) AND status = $3 RETURNING *',
      [req.user.id, friendId, 'accepted']
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "friendship_not_found",
          title: "Friendship Not Found",
          detail: "Friendship not found"
        }]
      });
    }

    // Create event for the other user
    await createEvent(friendId, 'friend_removed', {
      removedById: req.user.id,
      removedByUsername: req.user.username
    });

    res.json({
      data: {
        message: 'Friend removed successfully'
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;