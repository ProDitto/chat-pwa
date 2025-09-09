import jwt from 'jsonwebtoken';
import { pool } from '../database/init.js';
import { subscribeToChannel } from '../utils/pubsub.js';

const connectedUsers = new Map(); // Map of userId -> socket
const userSockets = new Map(); // Map of socketId -> userId

export function setupWebSocket(io) {
  // Subscribe to Redis channels
  subscribeToChannel('new_message', (message) => {
    const data = JSON.parse(message);
    data.memberIds.forEach(memberId => {
      const socket = connectedUsers.get(memberId);
      if (socket) {
        socket.emit('new_message', {
          conversationId: data.conversationId,
          message: data.message
        });
      }
    });
  });

  subscribeToChannel('game_update', (message) => {
    const data = JSON.parse(message);
    data.playerIds.forEach(playerId => {
      const socket = connectedUsers.get(playerId);
      if (socket) {
        socket.emit('game_update', {
          gameId: data.gameId,
          update: data.update
        });
      }
    });
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      
      // Verify user exists
      const result = await pool.query('SELECT id, username FROM users WHERE id = $1', [decoded.userId]);
      if (result.rows.length === 0) {
        return next(new Error('User not found'));
      }

      socket.userId = result.rows[0].id;
      socket.user = result.rows[0];
      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User ${socket.user.username} connected`);
    
    // Store user connection
    connectedUsers.set(socket.userId, socket);
    userSockets.set(socket.id, socket.userId);

    // Send user their online status
    socket.emit('connected', {
      userId: socket.userId,
      username: socket.user.username
    });

    // Handle heartbeat
    let heartbeatInterval;
    
    const startHeartbeat = () => {
      heartbeatInterval = setInterval(() => {
        socket.emit('ping');
      }, 30000); // 30 seconds
    };

    socket.on('pong', () => {
      // Reset heartbeat timer
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
      }
      startHeartbeat();
    });

    startHeartbeat();

    // Handle joining conversation rooms
    socket.on('join_conversation', async (data) => {
      try {
        const { conversationId } = data;

        // Verify user is member of conversation
        const memberResult = await pool.query(
          'SELECT id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
          [conversationId, socket.userId]
        );

        if (memberResult.rows.length > 0) {
          socket.join(`conversation:${conversationId}`);
          socket.emit('joined_conversation', { conversationId });
        }
      } catch (error) {
        socket.emit('error', { message: 'Failed to join conversation' });
      }
    });

    // Handle leaving conversation rooms
    socket.on('leave_conversation', (data) => {
      const { conversationId } = data;
      socket.leave(`conversation:${conversationId}`);
      socket.emit('left_conversation', { conversationId });
    });

    // Handle typing indicators
    socket.on('typing', async (data) => {
      try {
        const { conversationId, isTyping } = data;

        // Verify user is member of conversation
        const memberResult = await pool.query(
          'SELECT id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
          [conversationId, socket.userId]
        );

        if (memberResult.rows.length > 0) {
          socket.to(`conversation:${conversationId}`).emit('user_typing', {
            conversationId,
            userId: socket.userId,
            username: socket.user.username,
            isTyping
          });
        }
      } catch (error) {
        socket.emit('error', { message: 'Failed to send typing indicator' });
      }
    });

    socket.on('disconnect', () => {
      console.log(`User ${socket.user.username} disconnected`);
      
      // Clean up
      connectedUsers.delete(socket.userId);
      userSockets.delete(socket.id);
      
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
      }
    });
  });
}