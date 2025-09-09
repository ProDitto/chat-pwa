import express from 'express';
import { pool } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get user's conversations
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT 
        c.*,
        cm.last_read_server_timestamp,
        cm.role,
        (
          SELECT COUNT(*) FROM messages m
          WHERE m.conversation_id = c.id 
          AND m.server_timestamp > cm.last_read_server_timestamp
          AND m.sender_id != $1
        ) as unread_count,
        (
          SELECT json_agg(
            json_build_object(
              'id', u.id,
              'username', u.username,
              'profile_picture_url', u.profile_picture_url
            )
          )
          FROM conversation_members cm2
          JOIN users u ON cm2.user_id = u.id
          WHERE cm2.conversation_id = c.id AND u.id != $1
        ) as other_members,
        (
          SELECT json_build_object(
            'id', m.id,
            'content', m.content,
            'sender_id', m.sender_id,
            'server_timestamp', m.server_timestamp,
            'sender_username', u.username
          )
          FROM messages m
          JOIN users u ON m.sender_id = u.id
          WHERE m.conversation_id = c.id
          ORDER BY m.server_timestamp DESC
          LIMIT 1
        ) as last_message
      FROM conversations c
      JOIN conversation_members cm ON c.id = cm.conversation_id
      WHERE cm.user_id = $1
      ORDER BY c.updated_at DESC
    `, [req.user.id]);

    res.json({
      data: {
        conversations: result.rows
      }
    });
  } catch (error) {
    next(error);
  }
});

// Create direct conversation
router.post('/direct', authenticateToken, async (req, res, next) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_user_id",
          title: "Missing User ID",
          detail: "User ID is required"
        }]
      });
    }

    if (userId === req.user.id) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "self_conversation",
          title: "Invalid Conversation",
          detail: "Cannot create conversation with yourself"
        }]
      });
    }

    // Check if user exists and they are friends
    const userResult = await pool.query('SELECT id FROM users WHERE id = $1', [userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "user_not_found",
          title: "User Not Found",
          detail: "Target user not found"
        }]
      });
    }

    // Check if they are friends
    const friendshipResult = await pool.query(
      'SELECT id FROM friends WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)) AND status = $3',
      [req.user.id, userId, 'accepted']
    );

    if (friendshipResult.rows.length === 0) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "not_friends",
          title: "Not Friends",
          detail: "You can only create conversations with friends"
        }]
      });
    }

    // Check if conversation already exists
    const existingResult = await pool.query(`
      SELECT c.id FROM conversations c
      JOIN conversation_members cm1 ON c.id = cm1.conversation_id AND cm1.user_id = $1
      JOIN conversation_members cm2 ON c.id = cm2.conversation_id AND cm2.user_id = $2
      WHERE c.type = 'direct'
      AND (SELECT COUNT(*) FROM conversation_members cm3 WHERE cm3.conversation_id = c.id) = 2
    `, [req.user.id, userId]);

    if (existingResult.rows.length > 0) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "conversation_exists",
          title: "Conversation Exists",
          detail: "Direct conversation already exists with this user"
        }]
      });
    }

    // Create conversation
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const conversationResult = await client.query(
        'INSERT INTO conversations (type, created_by) VALUES ($1, $2) RETURNING *',
        ['direct', req.user.id]
      );

      const conversation = conversationResult.rows[0];

      // Add both users as members
      await client.query(
        'INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2), ($1, $3)',
        [conversation.id, req.user.id, userId]
      );

      await client.query('COMMIT');

      // Get conversation with member details
      const fullConversationResult = await pool.query(`
        SELECT 
          c.*,
          json_agg(
            json_build_object(
              'id', u.id,
              'username', u.username,
              'profile_picture_url', u.profile_picture_url
            )
          ) as members
        FROM conversations c
        JOIN conversation_members cm ON c.id = cm.conversation_id
        JOIN users u ON cm.user_id = u.id
        WHERE c.id = $1
        GROUP BY c.id
      `, [conversation.id]);

      res.status(201).json({
        data: {
          conversation: fullConversationResult.rows[0]
        }
      });

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
});

// Create group conversation
router.post('/groups', authenticateToken, async (req, res, next) => {
  try {
    const { name, slug, memberIds = [] } = req.body;

    if (!name || !slug) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_fields",
          title: "Missing Fields",
          detail: "Group name and slug are required"
        }]
      });
    }

    if (name.length > 100) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_name",
          title: "Invalid Name",
          detail: "Group name must be 100 characters or fewer"
        }]
      });
    }

    if (slug.length > 20) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_slug",
          title: "Invalid Slug",
          detail: "Group slug must be 20 characters or fewer"
        }]
      });
    }

    // Check if slug is unique
    const existingSlugResult = await pool.query('SELECT id FROM conversations WHERE slug = $1', [slug]);
    if (existingSlugResult.rows.length > 0) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "slug_taken",
          title: "Slug Taken",
          detail: "This group slug is already taken"
        }]
      });
    }

    // Validate member IDs (must be friends)
    const allMemberIds = [...new Set([req.user.id, ...memberIds])]; // Remove duplicates and ensure creator is included

    if (allMemberIds.length > 50) { // Reasonable limit
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "too_many_members",
          title: "Too Many Members",
          detail: "Group can have maximum 50 members"
        }]
      });
    }

    // Verify all member IDs exist and are friends with creator (except creator)
    for (const memberId of memberIds) {
      if (memberId === req.user.id) continue;

      const userResult = await pool.query('SELECT id FROM users WHERE id = $1', [memberId]);
      if (userResult.rows.length === 0) {
        return res.status(400).json({
          errors: [{
            status: "400",
            code: "invalid_member",
            title: "Invalid Member",
            detail: `User with ID ${memberId} not found`
          }]
        });
      }

      const friendshipResult = await pool.query(
        'SELECT id FROM friends WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)) AND status = $3',
        [req.user.id, memberId, 'accepted']
      );

      if (friendshipResult.rows.length === 0) {
        return res.status(400).json({
          errors: [{
            status: "400",
            code: "not_friends_with_member",
            title: "Not Friends",
            detail: `You can only add friends to the group`
          }]
        });
      }
    }

    // Create group
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const conversationResult = await client.query(
        'INSERT INTO conversations (type, name, slug, created_by) VALUES ($1, $2, $3, $4) RETURNING *',
        ['group', name, slug, req.user.id]
      );

      const conversation = conversationResult.rows[0];

      // Add creator as owner
      await client.query(
        'INSERT INTO conversation_members (conversation_id, user_id, role) VALUES ($1, $2, $3)',
        [conversation.id, req.user.id, 'owner']
      );

      // Add other members
      for (const memberId of memberIds) {
        if (memberId !== req.user.id) {
          await client.query(
            'INSERT INTO conversation_members (conversation_id, user_id, role) VALUES ($1, $2, $3)',
            [conversation.id, memberId, 'member']
          );
        }
      }

      await client.query('COMMIT');

      // Get conversation with member details
      const fullConversationResult = await pool.query(`
        SELECT 
          c.*,
          json_agg(
            json_build_object(
              'id', u.id,
              'username', u.username,
              'profile_picture_url', u.profile_picture_url,
              'role', cm.role
            )
          ) as members
        FROM conversations c
        JOIN conversation_members cm ON c.id = cm.conversation_id
        JOIN users u ON cm.user_id = u.id
        WHERE c.id = $1
        GROUP BY c.id
      `, [conversation.id]);

      res.status(201).json({
        data: {
          conversation: fullConversationResult.rows[0]
        }
      });

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
});

// Get conversation details
router.get('/:conversationId', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;

    // Check if user is member of conversation
    const memberResult = await pool.query(
      'SELECT role FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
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

    // Get conversation details
    const result = await pool.query(`
      SELECT 
        c.*,
        json_agg(
          json_build_object(
            'id', u.id,
            'username', u.username,
            'profile_picture_url', u.profile_picture_url,
            'role', cm.role
          )
        ) as members
      FROM conversations c
      JOIN conversation_members cm ON c.id = cm.conversation_id
      JOIN users u ON cm.user_id = u.id
      WHERE c.id = $1
      GROUP BY c.id
    `, [conversationId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "conversation_not_found",
          title: "Conversation Not Found",
          detail: "Conversation not found"
        }]
      });
    }

    res.json({
      data: {
        conversation: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Delete conversation (only direct conversations or leave group)
router.delete('/:conversationId', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId } = req.params;

    // Get conversation and user's membership
    const result = await pool.query(`
      SELECT c.type, cm.role, c.created_by
      FROM conversations c
      JOIN conversation_members cm ON c.id = cm.conversation_id
      WHERE c.id = $1 AND cm.user_id = $2
    `, [conversationId, req.user.id]);

    if (result.rows.length === 0) {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "not_member",
          title: "Not a Member",
          detail: "You are not a member of this conversation"
        }]
      });
    }

    const { type, role } = result.rows[0];

    if (type === 'direct') {
      // For direct conversations, remove the user from the conversation
      await pool.query('DELETE FROM conversation_members WHERE conversation_id = $1 AND user_id = $2', [conversationId, req.user.id]);

      // If no members left, delete the conversation
      const remainingMembers = await pool.query('SELECT COUNT(*) FROM conversation_members WHERE conversation_id = $1', [conversationId]);
      if (parseInt(remainingMembers.rows[0].count) === 0) {
        await pool.query('DELETE FROM conversations WHERE id = $1', [conversationId]);
      }
    } else {
      // For groups, user leaves the group
      await pool.query('DELETE FROM conversation_members WHERE conversation_id = $1 AND user_id = $2', [conversationId, req.user.id]);

      // If this was the last member, delete the group
      const remainingMembers = await pool.query('SELECT COUNT(*) FROM conversation_members WHERE conversation_id = $1', [conversationId]);
      if (parseInt(remainingMembers.rows[0].count) === 0) {
        await pool.query('DELETE FROM conversations WHERE id = $1', [conversationId]);
      } else if (role === 'owner') {
        // If owner leaves but there are other members, assign ownership to oldest member
        await pool.query(`
          UPDATE conversation_members 
          SET role = 'owner' 
          WHERE conversation_id = $1 
          AND user_id = (
            SELECT user_id FROM conversation_members 
            WHERE conversation_id = $1 
            ORDER BY joined_at ASC 
            LIMIT 1
          )
        `, [conversationId]);
      }
    }

    res.json({
      data: {
        message: 'Successfully left conversation'
      }
    });
  } catch (error) {
    next(error);
  }
});

// Remove member from group (owner/admin only)
router.delete('/:conversationId/members/:memberId', authenticateToken, async (req, res, next) => {
  try {
    const { conversationId, memberId } = req.params;

    // Check if current user can remove members
    const userRoleResult = await pool.query(
      'SELECT role FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [conversationId, req.user.id]
    );

    if (userRoleResult.rows.length === 0) {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "not_member",
          title: "Not a Member",
          detail: "You are not a member of this conversation"
        }]
      });
    }

    const userRole = userRoleResult.rows[0].role;
    if (!['owner', 'admin'].includes(userRole)) {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "insufficient_permissions",
          title: "Insufficient Permissions",
          detail: "Only owners and admins can remove members"
        }]
      });
    }

    // Check if target member exists in group
    const memberRoleResult = await pool.query(
      'SELECT role FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [conversationId, memberId]
    );

    if (memberRoleResult.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "member_not_found",
          title: "Member Not Found",
          detail: "User is not a member of this conversation"
        }]
      });
    }

    const memberRole = memberRoleResult.rows[0].role;

    // Owners cannot be removed except by themselves
    if (memberRole === 'owner') {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "cannot_remove_owner",
          title: "Cannot Remove Owner",
          detail: "Group owners cannot be removed"
        }]
      });
    }

    // Admins can only be removed by owners
    if (memberRole === 'admin' && userRole !== 'owner') {
      return res.status(403).json({
        errors: [{
          status: "403",
          code: "cannot_remove_admin",
          title: "Cannot Remove Admin",
          detail: "Only owners can remove admins"
        }]
      });
    }

    // Remove member
    await pool.query('DELETE FROM conversation_members WHERE conversation_id = $1 AND user_id = $2', [conversationId, memberId]);

    res.json({
      data: {
        message: 'Member removed successfully'
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;