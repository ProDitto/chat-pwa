# QuikChat - Full-Stack PWA Chat Application

A complete real-time chat and gaming PWA built with React, Node.js, PostgreSQL, and Redis.

## Features

### 🔐 Authentication & Security
- JWT-based authentication with access (8h) and refresh tokens (7d)
- Password requirements (minimum 8 characters)
- Password reset via OTP system
- Secure media file serving
- Rate limiting and input validation

### 💬 Real-time Messaging
- One-on-one and group conversations
- Real-time WebSocket communication with Socket.io
- Fallback to long polling after disconnection
- Message pagination with cursor-based loading
- Typing indicators and read receipts
- Message idempotency support
- 500 character message limit

### 👥 Friend Management
- Friend request and acceptance system
- User search functionality
- Friend removal capability

### 🎮 Interactive Games
- Tic-tac-toe implementation
- Game invitations and responses
- Server-authoritative game state
- Real-time game updates

### 📱 PWA Features
- Installable progressive web app
- Offline-first architecture
- Service worker for caching
- IndexedDB for local storage using Dexie.js
- Background sync capabilities
- Responsive design for all devices

### 🎨 Modern UI/UX
- Multiple theme support (Light, Dark, Purple, Green)
- Clean, Apple-inspired design aesthetics
- Smooth animations and micro-interactions
- Mobile-responsive layout
- Consistent 8px spacing system

### 📊 Real-time Features
- Live connection status indicator
- Real-time message delivery
- Game state synchronization
- Event feed for multi-device sync
- Redis pub/sub for message broadcasting

## Tech Stack

### Frontend
- **React 18** with TypeScript
- **Tailwind CSS** for styling
- **Socket.io Client** for real-time communication
- **Dexie.js** for IndexedDB management
- **Lucide React** for icons

### Backend
- **Node.js** with Express.js
- **PostgreSQL** for primary database
- **Redis** for caching and pub/sub
- **Socket.io** for WebSocket communication
- **JWT** for authentication
- **Multer** for file uploads
- **bcryptjs** for password hashing

### Security & Performance
- **Helmet** for security headers
- **CORS** configuration
- **Rate limiting**
- **Input validation and sanitization**
- **Cursor-based pagination**
- **Database indexing**

## Installation & Setup

### Prerequisites
- Node.js 18+
- PostgreSQL 12+
- Redis 6+

### Environment Setup

1. **Clone and install dependencies**:
```bash
git clone <repository-url>
cd quikchat
npm install
```

2. **Database Setup**:
```bash
# Start PostgreSQL and Redis services
# Create PostgreSQL database named 'quikchat'
createdb quikchat

# Copy environment file and configure
cp .env.example .env
```

3. **Configure Environment Variables** (`.env`):
```bash
# Database
POSTGRES_URL=postgresql://username:password@localhost:5432/quikchat
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=quikchat
POSTGRES_USER=username
POSTGRES_PASSWORD=password

# Redis
REDIS_URL=redis://localhost:6379
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT Secrets (use strong random strings)
JWT_ACCESS_SECRET=your_jwt_access_secret_here_minimum_32_characters
JWT_REFRESH_SECRET=your_jwt_refresh_secret_here_minimum_32_characters

# Server
PORT=3001
NODE_ENV=development

# File Upload
UPLOAD_DIR=uploads
MAX_FILE_SIZE=2097152

# Frontend URL (for CORS)
FRONTEND_URL=http://localhost:3000
```

4. **Initialize Database**:
```bash
npm run migrate
```

5. **Start Development Server**:
```bash
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001

### Production Deployment

1. **Build the application**:
```bash
npm run build
```

2. **Start production server**:
```bash
npm run build:server
```

3. **Configure production environment**:
- Set `NODE_ENV=production`
- Use strong secrets for JWT tokens
- Configure production PostgreSQL and Redis instances
- Set up HTTPS with proper SSL certificates
- Configure proper CORS origins

## API Documentation

### Authentication Endpoints
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - User logout
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/reset-password` - Reset password with OTP

### User Management
- `GET /api/users/me` - Get current user profile
- `PUT /api/users/me` - Update user profile
- `GET /api/users/search` - Search users

### Friend Management
- `GET /api/friends` - Get friends list
- `POST /api/friends/requests` - Send friend request
- `PUT /api/friends/requests/:id` - Accept/reject friend request
- `DELETE /api/friends/:id` - Remove friend

### Chat & Messaging
- `GET /api/chats` - Get user's conversations
- `POST /api/chats/direct` - Create direct conversation
- `POST /api/chats/groups` - Create group conversation
- `GET /api/chats/:id` - Get conversation details
- `DELETE /api/chats/:id` - Leave/delete conversation
- `GET /api/messages/:conversationId` - Get conversation messages
- `POST /api/messages/:conversationId` - Send message
- `PUT /api/messages/:conversationId/read` - Mark messages as read

### Games
- `GET /api/games` - Get user's games
- `POST /api/games/invite` - Create game invitation
- `PUT /api/games/:id/respond` - Accept/reject game invitation
- `POST /api/games/:id/move` - Make game move
- `GET /api/games/:id` - Get game details

### Media
- `POST /api/media/profile-picture` - Upload profile picture
- `GET /api/media/:filename` - Serve media file
- `DELETE /api/media/:filename` - Delete media file

### Events
- `GET /api/events` - Get user events
- `DELETE /api/events` - Delete processed events

## Database Schema

### Key Tables
- **users** - User accounts and profiles
- **sessions** - Authentication sessions with refresh tokens
- **conversations** - Chat conversations (direct/group)
- **conversation_members** - Conversation membership and roles
- **messages** - Chat messages with metadata
- **friends** - Friend relationships and requests
- **games** - Game sessions and state
- **events** - System events for multi-device sync

### Indexes
- Messages by conversation and timestamp
- Events by user and timestamp
- Friends by requester and addressee
- Sessions by user ID

## WebSocket Events

### Client → Server
- `join_conversation` - Join conversation room
- `leave_conversation` - Leave conversation room
- `typing` - Send typing indicator
- `pong` - Heartbeat response

### Server → Client
- `connected` - Connection confirmation
- `new_message` - New message received
- `user_typing` - User typing indicator
- `game_update` - Game state update
- `ping` - Heartbeat ping

## IndexedDB Schema (Dexie.js)

### Tables
- **messages** - Local message cache
- **conversations** - Conversation settings
- **events** - Offline event queue

### Features
- Automatic message caching
- Configurable message retention
- Offline event queuing
- Background sync support

## Contributing

1. Fork the repository
2. Create a feature branch
3. Follow the existing code style
4. Add tests for new functionality
5. Submit a pull request

## Security Considerations

- All passwords are hashed with bcrypt (12 rounds)
- JWT tokens use strong secrets
- Input validation on all endpoints
- Rate limiting to prevent abuse
- CORS properly configured
- File upload restrictions
- SQL injection prevention with parameterized queries

## Performance Features

- Cursor-based pagination for efficient data loading
- Database indexing for optimal query performance
- Redis caching for frequently accessed data
- WebSocket connection pooling
- Optimized IndexedDB queries
- 16KB page size limits for messages

## License

MIT License - see LICENSE file for details.