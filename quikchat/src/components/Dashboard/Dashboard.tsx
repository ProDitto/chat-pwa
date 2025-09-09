import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Users, Gamepad2, Plus, Clock } from 'lucide-react';
import { api } from '../../utils/api';
import { useAuth } from '../../contexts/AuthContext';

interface RecentActivity {
  conversations: any[];
  friends: any[];
  games: any[];
}

export default function Dashboard() {
  const { user } = useAuth();
  const [activity, setActivity] = useState<RecentActivity>({
    conversations: [],
    friends: [],
    games: []
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      const [conversationsRes, friendsRes, gamesRes] = await Promise.all([
        api.get('/chats?limit=5'),
        api.get('/friends'),
        api.get('/games?limit=5')
      ]);

      setActivity({
        conversations: conversationsRes.data.conversations || [],
        friends: friendsRes.data.friends || [],
        games: gamesRes.data.games || []
      });
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleString();
  };

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  const pendingFriends = activity.friends.filter(f => f.status === 'pending' && !f.is_requester);
  const activeFriends = activity.friends.filter(f => f.status === 'accepted');
  const pendingGames = activity.games.filter(g => g.status === 'invited' && g.player2_id === user?.id);
  const activeGames = activity.games.filter(g => g.status === 'in_progress');

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Welcome back, {user?.username}!
        </h1>
        <p className="text-gray-600 dark:text-gray-400 mt-2">
          Here's what's happening in your QuikChat world
        </p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
          <div className="flex items-center">
            <MessageCircle className="h-8 w-8 text-blue-500" />
            <div className="ml-3">
              <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Active Chats</h3>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {activity.conversations.length}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
          <div className="flex items-center">
            <Users className="h-8 w-8 text-green-500" />
            <div className="ml-3">
              <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Friends</h3>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {activeFriends.length}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
          <div className="flex items-center">
            <Gamepad2 className="h-8 w-8 text-purple-500" />
            <div className="ml-3">
              <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Active Games</h3>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {activeGames.length}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
          <div className="flex items-center">
            <Clock className="h-8 w-8 text-orange-500" />
            <div className="ml-3">
              <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Pending</h3>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {pendingFriends.length + pendingGames.length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Conversations */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Recent Chats</h2>
            <Link
              to="/chat"
              className="text-blue-500 hover:text-blue-600 text-sm font-medium"
            >
              View all
            </Link>
          </div>
          
          {activity.conversations.length === 0 ? (
            <div className="text-center py-8">
              <MessageCircle className="h-12 w-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-500 dark:text-gray-400">No conversations yet</p>
              <Link
                to="/chat"
                className="inline-flex items-center px-3 py-1 mt-2 border border-transparent text-sm font-medium rounded-md text-blue-700 bg-blue-100 hover:bg-blue-200 dark:bg-blue-900 dark:text-blue-200 dark:hover:bg-blue-800"
              >
                <Plus className="h-4 w-4 mr-1" />
                Start chatting
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {activity.conversations.slice(0, 5).map((conversation) => (
                <Link
                  key={conversation.id}
                  to={`/chat/${conversation.id}`}
                  className="block p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-medium text-gray-900 dark:text-white">
                        {conversation.type === 'group' 
                          ? conversation.name 
                          : conversation.other_members?.[0]?.username
                        }
                      </h3>
                      {conversation.last_message && (
                        <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                          {conversation.last_message.content}
                        </p>
                      )}
                    </div>
                    {conversation.unread_count > 0 && (
                      <div className="bg-blue-500 text-white text-xs rounded-full px-2 py-1 ml-2">
                        {conversation.unread_count}
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Pending Actions */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            Pending Actions
          </h2>
          
          <div className="space-y-4">
            {/* Pending Friend Requests */}
            {pendingFriends.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Friend Requests ({pendingFriends.length})
                </h3>
                <div className="space-y-2">
                  {pendingFriends.slice(0, 3).map((friend) => (
                    <div key={friend.id} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700 rounded-lg">
                      <span className="text-sm text-gray-900 dark:text-white">
                        {friend.friend_username}
                      </span>
                      <div className="flex space-x-2">
                        <button className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded hover:bg-green-200">
                          Accept
                        </button>
                        <button className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded hover:bg-red-200">
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pending Game Invitations */}
            {pendingGames.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Game Invitations ({pendingGames.length})
                </h3>
                <div className="space-y-2">
                  {pendingGames.slice(0, 3).map((game) => (
                    <div key={game.id} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700 rounded-lg">
                      <div>
                        <span className="text-sm text-gray-900 dark:text-white">
                          {game.player1_username}
                        </span>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Tic-tac-toe
                        </p>
                      </div>
                      <div className="flex space-x-2">
                        <button className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded hover:bg-green-200">
                          Accept
                        </button>
                        <button className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded hover:bg-red-200">
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* No pending actions */}
            {pendingFriends.length === 0 && pendingGames.length === 0 && (
              <div className="text-center py-8">
                <Clock className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                <p className="text-gray-500 dark:text-gray-400">No pending actions</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}