import express from 'express';
import { pool } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';
import { publishMessage } from '../utils/pubsub.js';

const router = express.Router();

// Get messages for a conversation
router.get('/:conversationId', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { cursor, limit = 50 } = req.query;

    // Verify user is member of conversation
    const memberResult = await pool.query(
      'SELECT id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [conversationId, req.user.id]
    );

    if (memberResult.rows.length === 0) {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "not_member",
          title: "Not a Member",
          detail: "You are not a member of this conversation"
        }]
      });
    }

    // Build query with cursor-based pagination
    let query = `
      SELECT 
        m.*,
        u.username as sender_username,
        u.profile_picture_url as sender_profile_picture_url
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.conversation_id = $1
    `;

    const params = [conversationId];
    let paramCount = 2;

    if (cursor) {
      query += ` AND m.server_timestamp < (SELECT server_timestamp FROM messages WHERE id = $${paramCount})`;
      params.push(cursor);
      paramCount++;
    }

    query += ` ORDER BY m.server_timestamp DESC LIMIT $${paramCount}`;
    params.push(Math.min(parseInt(limit), 100)); // Max 100 messages per request

    const result = await pool.query(query, params);

    // Calculate approximate size (16KB limit)
    let totalSize = 0;
    const messages = [];
    
    for (const message of result.rows) {
      const messageSize = JSON.stringify(message).length;
      if (totalSize + messageSize > 16384 && messages.length > 0) { // 16KB
        break;
      }
      messages.push(message);
      totalSize += messageSize;
    }

    // Reverse to get chronological order
    messages.reverse();

    res.json({
      data: {
        messages,
        hasMore: result.rows.length === parseInt(limit),
        nextCursor: messages.length > 0 ? messages[0].id : null
      }
    });
  } catch (error) {
    next(error);
  }
});

// Send message
router.post('/:conversationId', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { content, clientMessageId } = req.body;

    if (!content || content.trim().length === 0) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "empty_content",
          title: "Empty Content",
          detail: "Message content cannot be empty"
        }]
      });
    }

    if (content.length > 500) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "content_too_long",
          title: "Content Too Long",
          detail: "Message content must be 500 characters or fewer"
        }]
      });
    }

    // Verify user is member of conversation
    const memberResult = await pool.query(
      'SELECT id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [conversationId, req.user.id]
    );

    if (memberResult.rows.length === 0) {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "not_member",
          title: "Not a Member",
          detail: "You are not a member of this conversation"
        }]
      });
    }

    // Check for duplicate client message ID (idempotency)
    if (clientMessageId) {
      const existingResult = await pool.query(
        'SELECT id FROM messages WHERE client_message_id = $1 AND sender_id = $2',
        [clientMessageId, req.user.id]
      );

      if (existingResult.rows.length > 0) {
        // Return existing message
        const messageResult = await pool.query(`
          SELECT 
            m.*,
            u.username as sender_username,
            u.profile_picture_url as sender_profile_picture_url
          FROM messages m
          JOIN users u ON m.sender_id = u.id
          WHERE m.id = $1
        `, [existingResult.rows[0].id]);

        return res.json({
          data: {
            message: messageResult.rows[0]
          }
        });
      }
    }

    // Create message
    const result = await pool.query(`
      INSERT INTO messages (conversation_id, sender_id, content, client_message_id, server_timestamp)
      VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
      RETURNING *
    `, [conversationId, req.user.id, content.trim(), clientMessageId]);

    const message = result.rows[0];

    // Get message with sender details
    const messageWithSender = await pool.query(`
      SELECT 
        m.*,
        u.username as sender_username,
        u.profile_picture_url as sender_profile_picture_url
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.id = $1
    `, [message.id]);

    const fullMessage = messageWithSender.rows[0];

    // Update conversation's updated_at
    await pool.query('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = $1', [conversationId]);

    // Publish message to all conversation members via WebSocket
    const membersResult = await pool.query('SELECT user_id FROM conversation_members WHERE conversation_id = $1', [conversationId]);
    const memberIds = membersResult.rows.map(row => row.user_id);

    await publishMessage('new_message', {
      conversationId,
      message: fullMessage,
      memberIds
    });

    res.status(201).json({
      data: {
        message: fullMessage
      }
    });
  } catch (error) {
    next(error);
  }
});

// Mark messages as read
router.put('/:conversationId/read', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { timestamp } = req.body;

    // Verify user is member of conversation
    const memberResult = await pool.query(
      'SELECT id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [conversationId, req.user.id]
    );

    if (memberResult.rows.length === 0) {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "not_member",
          title: "Not a Member",
          detail: "You are not a member of this conversation"
        }]
      });
    }

    // Update last read timestamp
    const updateTimestamp = timestamp || new Date().toISOString();
    
    await pool.query(
      'UPDATE conversation_members SET last_read_server_timestamp = $1 WHERE conversation_id = $2 AND user_id = $3',
      [updateTimestamp, conversationId, req.user.id]
    );

    res.json({
      data: {
        message: 'Read status updated'
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;