import React, { useState, useEffect } from 'react';
import { ArrowLeft, Trophy, Clock, User } from 'lucide-react';
import { api, APIError } from '../../utils/api';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';

interface Game {
  id: string;
  type: string;
  status: string;
  player1_id: string;
  player1_username: string;
  player2_id: string;
  player2_username: string;
  winner_id?: string;
  winner_username?: string;
  current_player_id?: string;
  game_state: {
    board: (string | null)[];
    currentPlayer: 'X' | 'O';
    gameStatus: string;
  };
  created_at: string;
  updated_at: string;
}

interface TicTacToeGameProps {
  game: Game;
  onBack: () => void;
  onGameUpdate: (game: Game) => void;
}

export default function TicTacToeGame({ game: initialGame, onBack, onGameUpdate }: TicTacToeGameProps) {
  const [game, setGame] = useState<Game>(initialGame);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const { user } = useAuth();
  const { socket } = useSocket();

  useEffect(() => {
    setGame(initialGame);
  }, [initialGame]);

  useEffect(() => {
    if (socket) {
      socket.on('game_update', handleGameUpdate);
      
      return () => {
        socket.off('game_update', handleGameUpdate);
      };
    }
  }, [socket]);

  const handleGameUpdate = (data: any) => {
    if (data.gameId === game.id) {
      const updatedGame = { ...game, ...data.update };
      setGame(updatedGame);
      onGameUpdate(updatedGame);
    }
  };

  const handleCellClick = async (position: number) => {
    if (!canMakeMove() || game.game_state.board[position] !== null) {
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await api.post(`/games/${game.id}/move`, {
        move: { position }
      });
      
      const updatedGame = response.data.game;
      setGame(updatedGame);
      onGameUpdate(updatedGame);
    } catch (error) {
      if (error instanceof APIError) {
        setError(error.firstError?.detail || 'Failed to make move');
      } else {
        setError('Failed to make move');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGameResponse = async (action: 'accept' | 'reject') => {
    setIsLoading(true);
    setError('');

    try {
      if (action === 'accept') {
        const response = await api.put(`/games/${game.id}/respond`, { action });
        const updatedGame = response.data.game;
        setGame(updatedGame);
        onGameUpdate(updatedGame);
      } else {
        await api.put(`/games/${game.id}/respond`, { action });
        onBack(); // Game is deleted on rejection
      }
    } catch (error) {
      if (error instanceof APIError) {
        setError(error.firstError?.detail || `Failed to ${action} game`);
      } else {
        setError(`Failed to ${action} game`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const canMakeMove = () => {
    return game.status === 'in_progress' && 
           game.current_player_id === user?.id &&
           !isLoading;
  };

  const isMyTurn = () => {
    return game.current_player_id === user?.id;
  };

  const getPlayerSymbol = (playerId: string) => {
    return playerId === game.player1_id ? 'X' : 'O';
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleString();
  };

  const renderBoard = () => {
    return (
      <div className="grid grid-cols-3 gap-2 w-80 h-80 mx-auto">
        {game.game_state.board.map((cell, index) => (
          <button
            key={index}
            onClick={() => handleCellClick(index)}
            disabled={!canMakeMove() || cell !== null}
            className={`
              aspect-square border-2 border-gray-300 dark:border-gray-600 rounded-lg
              flex items-center justify-center text-4xl font-bold
              transition-all duration-200 hover:bg-gray-50 dark:hover:bg-gray-700
              ${cell === 'X' ? 'text-blue-500' : cell === 'O' ? 'text-purple-500' : ''}
              ${canMakeMove() && cell === null ? 'cursor-pointer' : 'cursor-not-allowed'}
              ${!canMakeMove() && cell === null ? 'opacity-50' : ''}
            `}
          >
            {cell}
          </button>
        ))}
      </div>
    );
  };

  const getStatusMessage = () => {
    if (game.status === 'invited') {
      if (game.player2_id === user?.id) {
        return (
          <div className="text-center space-y-4">
            <p className="text-lg text-gray-900 dark:text-white">
              {game.player1_username} invited you to play Tic-Tac-Toe!
            </p>
            <div className="flex items-center justify-center space-x-4">
              <button
                onClick={() => handleGameResponse('accept')}
                disabled={isLoading}
                className="px-6 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50 transition-colors"
              >
                Accept
              </button>
              <button
                onClick={() => handleGameResponse('reject')}
                disabled={isLoading}
                className="px-6 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 transition-colors"
              >
                Decline
              </button>
            </div>
          </div>
        );
      } else {
        return (
          <p className="text-lg text-gray-600 dark:text-gray-400 text-center">
            Waiting for {game.player2_username} to accept your invitation...
          </p>
        );
      }
    }

    if (game.status === 'in_progress') {
      if (isMyTurn()) {
        return (
          <div className="text-center">
            <p className="text-lg font-medium text-blue-600 dark:text-blue-400">
              Your turn! You are {getPlayerSymbol(user?.id || '')}
            </p>
          </div>
        );
      } else {
        const currentPlayerName = game.current_player_id === game.player1_id 
          ? game.player1_username 
          : game.player2_username;
        return (
          <div className="text-center">
            <p className="text-lg text-gray-600 dark:text-gray-400">
              Waiting for {currentPlayerName}'s move...
            </p>
          </div>
        );
      }
    }

    if (game.status === 'completed') {
      if (game.winner_id) {
        const isWinner = game.winner_id === user?.id;
        return (
          <div className="text-center space-y-2">
            <div className="flex items-center justify-center space-x-2">
              <Trophy className={`h-6 w-6 ${isWinner ? 'text-yellow-500' : 'text-gray-400'}`} />
              <p className={`text-lg font-medium ${
                isWinner ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
              }`}>
                {isWinner ? 'You won!' : `${game.winner_username} won!`}
              </p>
            </div>
          </div>
        );
      } else {
        return (
          <div className="text-center">
            <p className="text-lg text-gray-600 dark:text-gray-400">
              It's a draw!
            </p>
          </div>
        );
      }
    }

    return null;
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <button
          onClick={onBack}
          className="flex items-center space-x-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Back to Games</span>
        </button>

        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Tic-Tac-Toe</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Started {formatTime(game.created_at)}
          </p>
        </div>

        <div></div> {/* Spacer */}
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-200 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}

      {/* Players */}
      <div className="flex items-center justify-center space-x-8 mb-8">
        <div className={`flex items-center space-x-3 p-4 rounded-lg ${
          game.current_player_id === game.player1_id && game.status === 'in_progress'
            ? 'bg-blue-50 dark:bg-blue-900 border-2 border-blue-200 dark:border-blue-700'
            : 'bg-gray-50 dark:bg-gray-700'
        }`}>
          <div className="w-10 h-10 bg-blue-500 text-white rounded-full flex items-center justify-center font-bold">
            X
          </div>
          <div>
            <p className="font-medium text-gray-900 dark:text-white">
              {game.player1_username}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">Player 1</p>
          </div>
        </div>

        <div className="text-2xl font-bold text-gray-400">VS</div>

        <div className={`flex items-center space-x-3 p-4 rounded-lg ${
          game.current_player_id === game.player2_id && game.status === 'in_progress'
            ? 'bg-purple-50 dark:bg-purple-900 border-2 border-purple-200 dark:border-purple-700'
            : 'bg-gray-50 dark:bg-gray-700'
        }`}>
          <div className="w-10 h-10 bg-purple-500 text-white rounded-full flex items-center justify-center font-bold">
            O
          </div>
          <div>
            <p className="font-medium text-gray-900 dark:text-white">
              {game.player2_username}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">Player 2</p>
          </div>
        </div>
      </div>

      {/* Game Status */}
      <div className="mb-8">
        {getStatusMessage()}
      </div>

      {/* Game Board */}
      {(game.status === 'in_progress' || game.status === 'completed') && (
        <div className="mb-8">
          {renderBoard()}
        </div>
      )}

      {/* Game Info */}
      <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="flex items-center justify-center space-x-1 text-gray-500 dark:text-gray-400 mb-1">
              <Clock className="h-4 w-4" />
              <span className="text-sm">Status</span>
            </div>
            <span className="font-medium text-gray-900 dark:text-white">
              {game.status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
            </span>
          </div>
          
          <div>
            <div className="flex items-center justify-center space-x-1 text-gray-500 dark:text-gray-400 mb-1">
              <User className="h-4 w-4" />
              <span className="text-sm">Turn</span>
            </div>
            <span className="font-medium text-gray-900 dark:text-white">
              {game.status === 'in_progress' 
                ? (game.current_player_id === game.player1_id ? game.player1_username : game.player2_username)
                : '-'
              }
            </span>
          </div>

          <div>
            <div className="flex items-center justify-center space-x-1 text-gray-500 dark:text-gray-400 mb-1">
              <Trophy className="h-4 w-4" />
              <span className="text-sm">Winner</span>
            </div>
            <span className="font-medium text-gray-900 dark:text-white">
              {game.winner_username || (game.status === 'completed' ? 'Draw' : '-')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}