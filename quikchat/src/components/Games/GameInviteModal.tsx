import React, { useState, useEffect } from 'react';
import { X, Search, Gamepad2 } from 'lucide-react';
import { api, APIError } from '../../utils/api';

interface Friend {
  friend_id: string;
  friend_username: string;
  friend_email: string;
}

interface GameInviteModalProps {
  onClose: () => void;
  onGameInvited: (game: any) => void;
}

export default function GameInviteModal({ onClose, onGameInvited }: GameInviteModalProps) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selectedFriend, setSelectedFriend] = useState<string>('');
  const [gameType] = useState('tic_tac_toe'); // Only tic-tac-toe for MVP
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadFriends();
  }, []);

  const loadFriends = async () => {
    try {
      const response = await api.get('/friends');
      const acceptedFriends = response.data.friends
        .filter((f: any) => f.status === 'accepted')
        .map((f: any) => ({
          friend_id: f.friend_id,
          friend_username: f.friend_username,
          friend_email: f.friend_email
        }));
      setFriends(acceptedFriends);
    } catch (error) {
      console.error('Failed to load friends:', error);
    }
  };

  const filteredFriends = friends.filter(friend =>
    friend.friend_username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    friend.friend_email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedFriend) {
      setError('Please select a friend to invite');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await api.post('/games/invite', {
        player2Id: selectedFriend,
        type: gameType
      });
      
      onGameInvited(response.data.game);
    } catch (error) {
      if (error instanceof APIError) {
        setError(error.firstError?.detail || 'Failed to send game invitation');
      } else {
        setError('Failed to send game invitation');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center space-x-2">
            <Gamepad2 className="h-5 w-5 text-purple-500" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Invite to Game
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleInvite}>
          <div className="p-4 space-y-4">
            {error && (
              <div className="bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-200 px-3 py-2 rounded-lg text-sm">
                {error}
              </div>
            )}

            {/* Game Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Game Type
              </label>
              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900 rounded-lg flex items-center justify-center">
                    <Gamepad2 className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-900 dark:text-white">Tic-Tac-Toe</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Classic 3x3 grid game</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Friend Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Select Friend to Invite
              </label>
              
              {/* Search */}
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search friends..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
              </div>

              {/* Friends List */}
              <div className="max-h-48 overflow-y-auto border border-gray-200 dark:border-gray-600 rounded-lg">
                {filteredFriends.length === 0 ? (
                  <div className="p-4 text-center text-gray-500 dark:text-gray-400 text-sm">
                    {friends.length === 0 ? 'No friends available' : 'No matching friends'}
                  </div>
                ) : (
                  <div className="divide-y divide-gray-200 dark:divide-gray-600">
                    {filteredFriends.map((friend) => (
                      <label
                        key={friend.friend_id}
                        className="flex items-center p-3 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
                      >
                        <input
                          type="radio"
                          name="selectedFriend"
                          value={friend.friend_id}
                          checked={selectedFriend === friend.friend_id}
                          onChange={(e) => setSelectedFriend(e.target.value)}
                          className="mr-3 text-purple-600 focus:ring-purple-500 border-gray-300 dark:border-gray-600"
                        />
                        <div className="flex items-center space-x-3">
                          <div className="w-8 h-8 bg-gray-300 dark:bg-gray-600 rounded-full flex items-center justify-center">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                              {friend.friend_username[0].toUpperCase()}
                            </span>
                          </div>
                          <div className="flex-1">
                            <div className="text-sm font-medium text-gray-900 dark:text-white">
                              {friend.friend_username}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {friend.friend_email}
                            </div>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 p-4 border-t border-gray-200 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || !selectedFriend}
              className="px-4 py-2 bg-purple-500 text-white text-sm font-medium rounded-lg hover:bg-purple-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? 'Sending...' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}