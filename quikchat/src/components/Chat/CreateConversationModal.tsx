import React, { useState, useEffect } from 'react';
import { X, Search, Users, User } from 'lucide-react';
import { api, APIError } from '../../utils/api';

interface Friend {
  friend_id: string;
  friend_username: string;
  friend_email: string;
}

interface CreateConversationModalProps {
  onClose: () => void;
  onConversationCreated: (conversation: any) => void;
}

export default function CreateConversationModal({
  onClose,
  onConversationCreated
}: CreateConversationModalProps) {
  const [activeTab, setActiveTab] = useState<'direct' | 'group'>('direct');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupSlug, setGroupSlug] = useState('');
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

  const handleFriendToggle = (friendId: string) => {
    setSelectedFriends(prev =>
      prev.includes(friendId)
        ? prev.filter(id => id !== friendId)
        : [...prev, friendId]
    );
  };

  const handleCreateDirect = async () => {
    if (selectedFriends.length !== 1) {
      setError('Please select exactly one friend for a direct conversation');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await api.post('/chats/direct', {
        userId: selectedFriends[0]
      });
      onConversationCreated(response.data.conversation);
      onClose();
    } catch (error) {
      if (error instanceof APIError) {
        setError(error.firstError?.detail || 'Failed to create conversation');
      } else {
        setError('Failed to create conversation');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || !groupSlug.trim()) {
      setError('Group name and slug are required');
      return;
    }

    if (selectedFriends.length === 0) {
      setError('Please select at least one friend to add to the group');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await api.post('/chats/groups', {
        name: groupName.trim(),
        slug: groupSlug.trim(),
        memberIds: selectedFriends
      });
      onConversationCreated(response.data.conversation);
      onClose();
    } catch (error) {
      if (error instanceof APIError) {
        setError(error.firstError?.detail || 'Failed to create group');
      } else {
        setError('Failed to create group');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'direct') {
      handleCreateDirect();
    } else {
      handleCreateGroup();
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            New Conversation
          </h2>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 dark:border-gray-700">
          <button
            onClick={() => setActiveTab('direct')}
            className={`flex-1 flex items-center justify-center px-4 py-3 text-sm font-medium ${
              activeTab === 'direct'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            <User className="h-4 w-4 mr-2" />
            Direct Message
          </button>
          <button
            onClick={() => setActiveTab('group')}
            className={`flex-1 flex items-center justify-center px-4 py-3 text-sm font-medium ${
              activeTab === 'group'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            <Users className="h-4 w-4 mr-2" />
            Group Chat
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-4 space-y-4">
            {error && (
              <div className="bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-200 px-3 py-2 rounded-lg text-sm">
                {error}
              </div>
            )}

            {/* Group Info */}
            {activeTab === 'group' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Group Name
                  </label>
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter group name"
                    maxLength={100}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Group Slug
                  </label>
                  <input
                    type="text"
                    value={groupSlug}
                    onChange={(e) => setGroupSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="groupslug"
                    maxLength={20}
                    required
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Unique identifier for your group (lowercase, no spaces)
                  </p>
                </div>
              </div>
            )}

            {/* Friend Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {activeTab === 'direct' ? 'Select Friend' : 'Add Friends'}
              </label>
              
              {/* Search */}
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search friends..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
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
                          type={activeTab === 'direct' ? 'radio' : 'checkbox'}
                          name={activeTab === 'direct' ? 'selectedFriend' : undefined}
                          checked={selectedFriends.includes(friend.friend_id)}
                          onChange={() => handleFriendToggle(friend.friend_id)}
                          className="mr-3 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600"
                        />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-gray-900 dark:text-white">
                            {friend.friend_username}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {friend.friend_email}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {activeTab === 'group' && selectedFriends.length > 0 && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                  {selectedFriends.length} friend{selectedFriends.length !== 1 ? 's' : ''} selected
                </p>
              )}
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
              disabled={isLoading || selectedFriends.length === 0}
              className="px-4 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}