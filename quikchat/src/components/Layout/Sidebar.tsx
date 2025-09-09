import { Link, useLocation } from 'react-router-dom';
import { MessageCircle, Home, Gamepad2, User, Wifi, WifiOff } from 'lucide-react';
import { useSocket } from '../../contexts/SocketContext';

const navigation = [
  { name: 'Dashboard', href: '/', icon: Home },
  { name: 'Chat', href: '/chat', icon: MessageCircle },
  { name: 'Games', href: '/games', icon: Gamepad2 },
  { name: 'Profile', href: '/profile', icon: User },
];

export default function Sidebar() {
  const location = useLocation();
  const { isConnected } = useSocket();

  return (
    <div className="w-64 bg-white dark:bg-gray-800 shadow-lg flex flex-col">
      <div className="flex items-center justify-center h-16 px-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center space-x-2">
          <MessageCircle className="h-8 w-8 text-blue-500" />
          <span className="text-xl font-bold text-gray-900 dark:text-white">QuikChat</span>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-2 bg-gray-50 dark:bg-gray-700">
        <div className={`flex items-center space-x-2 text-xs ${
          isConnected ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
        }`}>
          {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </div>

      <nav className="flex-1 px-4 py-4 space-y-1">
        {navigation.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.href || 
                          (item.href !== '/' && location.pathname.startsWith(item.href));
          
          return (
            <Link
              key={item.name}
              to={item.href}
              className={`group flex items-center px-2 py-2 text-sm font-medium rounded-lg transition-colors ${
                isActive
                  ? 'bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-200'
                  : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <Icon className="mr-3 h-5 w-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}