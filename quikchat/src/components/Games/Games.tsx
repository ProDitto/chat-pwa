import React, { useState, useEffect } from 'react';
import { Plus, Trophy, Clock, Users } from 'lucide-react';
import { api } from '../../utils/api';
import GameInviteModal from './GameInviteModal';
import TicTacToeGame from './TicTacToeGame';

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
  game_state: any;
  created_at: string;
  updated_at: string;
}

export default function Games() {
  const [games, setGames] = useState<Game[]>([]);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'invitations' | 'completed'>('active');

  useEffect(() => {
    loadGames();
  }, []);

  const loadGames = async () => {
    try {
      const response = await api.get('/games');
      setGames(response.data.games || []);
    } catch (error) {
      console.error('Failed to load games:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGameInvited = (game: Game) => {
    setGames(prev => [game, ...prev]);
    setShowInviteModal(false);
  };

  const handleGameSelect = (game: Game) => {
    setSelectedGame(game);
  };

  const handleGameUpdate = (updatedGame: Game) => {
    setGames(prev => 
      prev.map(game => game.id === updatedGame.id ? updatedGame : game)
    );
    if (selectedGame && selectedGame.id === updatedGame.id) {
      setSelectedGame(updatedGame);
    }
  };

  const getFilteredGames = () => {
    switch (activeTab) {
      case 'active':
        return games.filter(game => game.status === 'in_progress');
      case 'invitations':
        return games.filter(game => game.status === 'invited');
      case 'completed':
        return games.filter(game => game.status === 'completed');
      default:
        return games;
    }
  };

  const formatDate = (timestamp: string) => {
    return new Date(timestamp).toLocaleDateString([], { 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getGameStatusColor = (status: string) => {
    switch (status) {
      case 'invited':
        return 'text-yellow-600 bg-yellow-100 dark:text-yellow-400 dark:bg-yellow-900';
      case 'in_progress':
        return 'text-blue-600 bg-blue-100 dark:text-blue-400 dark:bg-blue-900';
      case 'completed':
        return 'text-green-600 bg-green-100 dark:text-green-400 dark:bg-green-900';
      default:
        return 'text-gray-600 bg-gray-100 dark:text-gray-400 dark:bg-gray-900';
    }
  };

  if (selectedGame) {
    return (
      <div className="h-full">
        <TicTacToeGame
          game={selectedGame}
          onBack={() => setSelectedGame(null)}
          onGameUpdate={handleGameUpdate}
        />
      </div>
    );
  }

  return (
    <>
      <div className="p-6 h-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Games</h1>
            <p className="text-gray-600 dark:text-gray-400">Challenge your friends to games</p>
          </div>
          <button
            onClick={() => setShowInviteModal(true)}
            className="inline-flex items-center px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
          >
            <Plus className="h-4 w-4 mr-2" />
            New Game
          </button>
        </div>

        {/* Tabs */}
        <div className="flex space-x-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 mb-6">
          {[
            { key: 'active', label: 'Active', icon: Clock },
            { key: 'invitations', label: 'Invitations', icon: Users },
            { key: 'completed', label: 'Completed', icon: Trophy },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex-1 flex items-center justify-center px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeTab === tab.key
                    ? 'bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              >
                <Icon className="h-4 w-4 mr-2" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Games List */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            </div>
          ) : getFilteredGames().length === 0 ? (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-4">
                {activeTab === 'active' && <Clock className="w-16 h-16 mx-auto" />}
                {activeTab === 'invitations' && <Users className="w-16 h-16 mx-auto" />}
                {activeTab === 'completed' && <Trophy className="w-16 h-16 mx-auto" />}
              </div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                No {activeTab} games
              </h3>
              <p className="text-gray-500 dark:text-gray-400 mb-4">
                {activeTab === 'active' && "You don't have any active games right now."}
                {activeTab === 'invitations' && "No pending game invitations."}
                {activeTab === 'completed' && "No completed games yet."}
              </p>
              {activeTab !== 'completed' && (
                <button
                  onClick={() => setShowInviteModal(true)}
                  className="inline-flex items-center px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Start a new game
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {getFilteredGames().map((game) => (
                <div
                  key={game.id}
                  onClick={() => handleGameSelect(game)}
                  className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 hover:shadow-xl transition-shadow cursor-pointer border border-gray-200 dark:border-gray-700"
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                      Tic-Tac-Toe
                    </h3>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getGameStatusColor(game.status)}`}>
                      {game.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center text-sm font-medium">
                          {game.player1_username[0].toUpperCase()}
                        </div>
                        <span className="text-sm text-gray-900 dark:text-white">
                          {game.player1_username}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500 dark:text-gray-400">vs</span>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm text-gray-900 dark:text-white">
                          {game.player2_username}
                        </span>
                        <div className="w-8 h-8 bg-purple-100 dark:bg-purple-900 text-purple-600 dark:text-purple-400 rounded-full flex items-center justify-center text-sm font-medium">
                          {game.player2_username[0].toUpperCase()}
                        </div>
                      </div>
                    </div>

                    {game.status === 'completed' && game.winner_username && (
                      <div className="text-center py-2 bg-yellow-50 dark:bg-yellow-900 rounded-lg">
                        <div className="flex items-center justify-center space-x-1">
                          <Trophy className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
                          <span className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                            {game.winner_username} won!
                          </span>
                        </div>
                      </div>
                    )}

                    {game.status === 'completed' && !game.winner_username && (
                      <div className="text-center py-2 bg-gray-50 dark:bg-gray-700 rounded-lg">
                        <span className="text-sm text-gray-600 dark:text-gray-400">
                          Draw
                        </span>
                      </div>
                    )}

                    <div className="text-xs text-gray-500 dark:text-gray-400 text-center">
                      {formatDate(game.updated_at)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showInviteModal && (
        <GameInviteModal
          onClose={() => setShowInviteModal(false)}
          onGameInvited={handleGameInvited}
        />
      )}
    </>
  );
}