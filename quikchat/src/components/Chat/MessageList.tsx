import React from 'react';

interface Message {
  id: string;
  content: string;
  sender_id: string;
  sender_username: string;
  server_timestamp: string;
  client_message_id?: string;
}

interface MessageListProps {
  messages: Message[];
  currentUserId: string;
}

export default function MessageList({ messages, currentUserId }: MessageListProps) {
  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const messageDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    
    if (messageDate.getTime() === today.getTime()) {
      return 'Today';
    } else if (messageDate.getTime() === today.getTime() - 24 * 60 * 60 * 1000) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString([], { 
        month: 'short', 
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
      });
    }
  };

  const shouldShowDateSeparator = (currentMessage: Message, previousMessage?: Message) => {
    if (!previousMessage) return true;
    
    const currentDate = new Date(currentMessage.server_timestamp).toDateString();
    const previousDate = new Date(previousMessage.server_timestamp).toDateString();
    
    return currentDate !== previousDate;
  };

  const shouldShowSenderName = (currentMessage: Message, previousMessage?: Message) => {
    if (!previousMessage) return true;
    
    // Show sender name if different sender or more than 5 minutes gap
    const currentTime = new Date(currentMessage.server_timestamp).getTime();
    const previousTime = new Date(previousMessage.server_timestamp).getTime();
    const timeDiff = currentTime - previousTime;
    
    return currentMessage.sender_id !== previousMessage.sender_id || timeDiff > 5 * 60 * 1000;
  };

  return (
    <div className="space-y-1">
      {messages.map((message, index) => {
        const previousMessage = index > 0 ? messages[index - 1] : undefined;
        const isOwnMessage = message.sender_id === currentUserId;
        const showDateSeparator = shouldShowDateSeparator(message, previousMessage);
        const showSenderName = shouldShowSenderName(message, previousMessage) && !isOwnMessage;

        return (
          <div key={message.id}>
            {showDateSeparator && (
              <div className="flex items-center justify-center my-4">
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full px-3 py-1">
                  <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                    {formatDate(message.server_timestamp)}
                  </span>
                </div>
              </div>
            )}

            <div className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-xs lg:max-w-md ${isOwnMessage ? 'order-1' : 'order-2'}`}>
                {showSenderName && (
                  <div className="mb-1 px-3">
                    <span className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                      {message.sender_username}
                    </span>
                  </div>
                )}
                
                <div
                  className={`px-4 py-2 rounded-2xl ${
                    isOwnMessage
                      ? 'bg-blue-500 text-white'
                      : 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600'
                  }`}
                >
                  <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
                  <div className={`text-xs mt-1 ${isOwnMessage ? 'text-blue-100' : 'text-gray-500 dark:text-gray-400'}`}>
                    {formatTime(message.server_timestamp)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}