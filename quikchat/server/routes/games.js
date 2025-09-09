import express from 'express';
import { pool } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';
import { createEvent } from '../utils/events.js';
import { publishMessage } from '../utils/pubsub.js';

const router = express.Router();

// Get user's games
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT 
        g.*,
        u1.username as player1_username,
        u1.profile_picture_url as player1_profile_picture_url,
        u2.username as player2_username,
        u2.profile_picture_url as player2_profile_picture_url,
        winner.username as winner_username
      FROM games g
      JOIN users u1 ON g.player1_id = u1.id
      JOIN users u2 ON g.player2_id = u2.id
      LEFT JOIN users winner ON g.winner_id = winner.id
      WHERE g.player1_id = $1 OR g.player2_id = $1
      ORDER BY g.created_at DESC
    `, [req.user.id]);

    res.json({
      data: {
        games: result.rows
      }
    });
  } catch (error) {
    next(error);
  }
});

// Create game invitation
router.post('/invite', authenticateToken, async (req, res, next) => {
  try {
    const { player2Id, type = 'tic_tac_toe' } = req.body;

    if (!player2Id) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_player",
          title: "Missing Player",
          detail: "Player 2 ID is required"
        }]
      });
    }

    if (player2Id === req.user.id) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "self_game",
          title: "Invalid Game",
          detail: "Cannot create game with yourself"
        }]
      });
    }

    // Check if player2 exists and they are friends
    const friendshipResult = await pool.query(
      'SELECT id FROM friends WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)) AND status = $3',
      [req.user.id, player2Id, 'accepted']
    );

    if (friendshipResult.rows.length === 0) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "not_friends",
          title: "Not Friends",
          detail: "You can only play games with friends"
        }]
      });
    }

    // Create initial game state for tic-tac-toe
    const initialGameState = {
      board: Array(9).fill(null),
      currentPlayer: 'X',
      gameStatus: 'in_progress'
    };

    // Create game
    const result = await pool.query(`
      INSERT INTO games (type, player1_id, player2_id, status, current_player_id, game_state)
      VALUES ($1, $2, $3, 'invited', $2, $4)
      RETURNING *
    `, [type, req.user.id, player2Id, JSON.stringify(initialGameState)]);

    const game = result.rows[0];

    // Create event for player2
    await createEvent(player2Id, 'game_invitation_received', {
      gameId: game.id,
      gameType: type,
      inviterId: req.user.id,
      inviterUsername: req.user.username
    });

    // Get game with player details
    const gameWithPlayers = await pool.query(`
      SELECT 
        g.*,
        u1.username as player1_username,
        u1.profile_picture_url as player1_profile_picture_url,
        u2.username as player2_username,
        u2.profile_picture_url as player2_profile_picture_url
      FROM games g
      JOIN users u1 ON g.player1_id = u1.id
      JOIN users u2 ON g.player2_id = u2.id
      WHERE g.id = $1
    `, [game.id]);

    res.status(201).json({
      data: {
        game: gameWithPlayers.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Accept/Reject game invitation
router.put('/:gameId/respond', authenticateToken, async (req, res, next) => {
  try {
    const { gameId } = req.params;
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

    // Get game
    const gameResult = await pool.query(
      'SELECT * FROM games WHERE id = $1 AND player2_id = $2 AND status = $3',
      [gameId, req.user.id, 'invited']
    );

    if (gameResult.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "game_not_found",
          title: "Game Not Found",
          detail: "Game invitation not found or already responded to"
        }]
      });
    }

    const game = gameResult.rows[0];

    if (action === 'reject') {
      // Delete the game
      await pool.query('DELETE FROM games WHERE id = $1', [gameId]);

      // Create event for player1
      await createEvent(game.player1_id, 'game_invitation_rejected', {
        gameId: game.id,
        gameType: game.type,
        rejectedById: req.user.id,
        rejectedByUsername: req.user.username
      });

      return res.json({
        data: {
          message: 'Game invitation rejected'
        }
      });
    }

    // Accept the game
    const result = await pool.query(
      'UPDATE games SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      ['in_progress', gameId]
    );

    // Create event for player1
    await createEvent(game.player1_id, 'game_invitation_accepted', {
      gameId: game.id,
      gameType: game.type,
      acceptedById: req.user.id,
      acceptedByUsername: req.user.username
    });

    // Publish game update to both players
    await publishMessage('game_update', {
      gameId: game.id,
      playerIds: [game.player1_id, game.player2_id],
      update: { status: 'in_progress' }
    });

    res.json({
      data: {
        game: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Make a move
router.post('/:gameId/move', authenticateToken, async (req, res, next) => {
  try {
    const { gameId } = req.params;
    const { move } = req.body; // For tic-tac-toe: { position: 0-8 }

    if (!move || typeof move.position !== 'number') {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_move",
          title: "Invalid Move",
          detail: "Move data is required"
        }]
      });
    }

    // Get game
    const gameResult = await pool.query(
      'SELECT * FROM games WHERE id = $1 AND (player1_id = $2 OR player2_id = $2) AND status = $3',
      [gameId, req.user.id, 'in_progress']
    );

    if (gameResult.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "game_not_found",
          title: "Game Not Found",
          detail: "Game not found or not in progress"
        }]
      });
    }

    const game = gameResult.rows[0];

    // Check if it's the player's turn
    if (game.current_player_id !== req.user.id) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "not_your_turn",
          title: "Not Your Turn",
          detail: "It's not your turn"
        }]
      });
    }

    // Process tic-tac-toe move
    const gameState = game.game_state;
    const { position } = move;

    // Validate move
    if (position < 0 || position > 8 || gameState.board[position] !== null) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_position",
          title: "Invalid Position",
          detail: "Invalid or occupied position"
        }]
      });
    }

    // Determine player symbol
    const playerSymbol = game.player1_id === req.user.id ? 'X' : 'O';
    
    // Make move
    gameState.board[position] = playerSymbol;

    // Check for winner
    const winner = checkTicTacToeWinner(gameState.board);
    let nextPlayerId = game.player1_id === req.user.id ? game.player2_id : game.player1_id;
    let gameStatus = 'in_progress';
    let winnerId = null;

    if (winner) {
      gameStatus = 'completed';
      winnerId = req.user.id;
      nextPlayerId = null;
    } else if (gameState.board.every(cell => cell !== null)) {
      // Draw
      gameStatus = 'completed';
      nextPlayerId = null;
    }

    gameState.gameStatus = gameStatus;

    // Update game
    const result = await pool.query(`
      UPDATE games 
      SET game_state = $1, current_player_id = $2, status = $3, winner_id = $4, updated_at = CURRENT_TIMESTAMP
      WHERE id = $5 
      RETURNING *
    `, [JSON.stringify(gameState), nextPlayerId, gameStatus, winnerId, gameId]);

    const updatedGame = result.rows[0];

    // Create events if game completed
    if (gameStatus === 'completed') {
      const player1Event = winnerId === game.player1_id ? 'game_won' : winnerId === game.player2_id ? 'game_lost' : 'game_draw';
      const player2Event = winnerId === game.player2_id ? 'game_won' : winnerId === game.player1_id ? 'game_lost' : 'game_draw';

      await createEvent(game.player1_id, player1Event, {
        gameId: game.id,
        gameType: game.type,
        opponentId: game.player2_id
      });

      await createEvent(game.player2_id, player2Event, {
        gameId: game.id,
        gameType: game.type,
        opponentId: game.player1_id
      });
    }

    // Publish game update to both players
    await publishMessage('game_update', {
      gameId: game.id,
      playerIds: [game.player1_id, game.player2_id],
      update: updatedGame
    });

    // Get game with player details
    const gameWithPlayers = await pool.query(`
      SELECT 
        g.*,
        u1.username as player1_username,
        u1.profile_picture_url as player1_profile_picture_url,
        u2.username as player2_username,
        u2.profile_picture_url as player2_profile_picture_url,
        winner.username as winner_username
      FROM games g
      JOIN users u1 ON g.player1_id = u1.id
      JOIN users u2 ON g.player2_id = u2.id
      LEFT JOIN users winner ON g.winner_id = winner.id
      WHERE g.id = $1
    `, [game.id]);

    res.json({
      data: {
        game: gameWithPlayers.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get game details
router.get('/:gameId', authenticateToken, async (req, res, next) => {
  try {
    const { gameId } = req.params;

    const result = await pool.query(`
      SELECT 
        g.*,
        u1.username as player1_username,
        u1.profile_picture_url as player1_profile_picture_url,
        u2.username as player2_username,
        u2.profile_picture_url as player2_profile_picture_url,
        winner.username as winner_username
      FROM games g
      JOIN users u1 ON g.player1_id = u1.id
      JOIN users u2 ON g.player2_id = u2.id
      LEFT JOIN users winner ON g.winner_id = winner.id
      WHERE g.id = $1 AND (g.player1_id = $2 OR g.player2_id = $2)
    `, [gameId, req.user.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        errors: [{
          status: "404",
          code: "game_not_found",
          title: "Game Not Found",
          detail: "Game not found"
        }]
      });
    }

    res.json({
      data: {
        game: result.rows[0]
      }
    });
  } catch (error) {
    next(error);
  }
});

// Tic-tac-toe winner checking function
function checkTicTacToeWinner(board) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
    [0, 4, 8], [2, 4, 6] // Diagonals
  ];

  for (const line of lines) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }

  return null;
}

export default router;