import Dexie, { Table } from 'dexie';

export interface LocalMessage {
  id?: number;
  serverId: string;
  conversationId: string;
  senderId: string;
  content: string;
  serverTimestamp: string;
  clientMessageId?: string;
  senderUsername?: string;
  senderProfilePictureUrl?: string;
}

export interface LocalConversation {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  slug?: string;
  lastClearTimestamp?: string;
  retainMessageCount: number;
}

export interface LocalEvent {
  id?: number;
  serverId: string;
  type: string;
  payload: any;
  serverTimestamp: string;
  processed: boolean;
}

class QuikChatDB extends Dexie {
  messages!: Table<LocalMessage>;
  conversations!: Table<LocalConversation>;
  events!: Table<LocalEvent>;

  constructor() {
    super('QuikChatDB');
    
    this.version(1).stores({
      messages: '++id, serverId, conversationId, serverTimestamp',
      conversations: 'id, type',
      events: '++id, serverId, serverTimestamp, processed'
    });
  }
}

export const db = new QuikChatDB();

export async function initializeDatabase() {
  try {
    await db.open();
    console.log('IndexedDB initialized successfully');
  } catch (error) {
    console.error('Failed to initialize IndexedDB:', error);
  }
}

// Message management
export async function storeMessage(message: Omit<LocalMessage, 'id'>) {
  try {
    await db.messages.add(message);
  } catch (error) {
    console.error('Failed to store message:', error);
  }
}

export async function getMessages(conversationId: string, limit: number = 50, before?: string) {
  try {
    let query = db.messages
      .where('conversationId')
      .equals(conversationId);

    if (before) {
      query = query.and(msg => msg.serverTimestamp < before);
    }

    return await query
      .orderBy('serverTimestamp')
      .reverse()
      .limit(limit)
      .toArray();
  } catch (error) {
    console.error('Failed to get messages:', error);
    return [];
  }
}

export async function clearConversationHistory(conversationId: string, retainCount: number = 20) {
  try {
    // Get all messages for conversation
    const messages = await db.messages
      .where('conversationId')
      .equals(conversationId)
      .orderBy('serverTimestamp')
      .reverse()
      .toArray();

    // Keep only the latest N messages
    if (messages.length > retainCount) {
      const messagesToDelete = messages.slice(retainCount);
      const idsToDelete = messagesToDelete.map(msg => msg.id!).filter(id => id !== undefined);
      
      await db.messages.bulkDelete(idsToDelete);
    }

    // Update conversation settings
    await db.conversations.put({
      id: conversationId,
      type: 'direct', // This will be overridden by actual conversation data
      lastClearTimestamp: new Date().toISOString(),
      retainMessageCount: retainCount
    });
  } catch (error) {
    console.error('Failed to clear conversation history:', error);
  }
}

// Event management
export async function storeEvent(event: Omit<LocalEvent, 'id'>) {
  try {
    await db.events.add(event);
  } catch (error) {
    console.error('Failed to store event:', error);
  }
}

export async function getUnprocessedEvents() {
  try {
    return await db.events
      .where('processed')
      .equals(false)
      .orderBy('serverTimestamp')
      .toArray();
  } catch (error) {
    console.error('Failed to get unprocessed events:', error);
    return [];
  }
}

export async function markEventProcessed(eventId: number) {
  try {
    await db.events.update(eventId, { processed: true });
  } catch (error) {
    console.error('Failed to mark event as processed:', error);
  }
}

// Conversation management
export async function updateConversationSettings(conversationId: string, settings: Partial<LocalConversation>) {
  try {
    const existing = await db.conversations.get(conversationId);
    if (existing) {
      await db.conversations.update(conversationId, settings);
    } else {
      await db.conversations.put({
        id: conversationId,
        type: 'direct',
        retainMessageCount: 20,
        ...settings
      });
    }
  } catch (error) {
    console.error('Failed to update conversation settings:', error);
  }
}

export async function getConversationSettings(conversationId: string): Promise<LocalConversation | null> {
  try {
    return await db.conversations.get(conversationId) || null;
  } catch (error) {
    console.error('Failed to get conversation settings:', error);
    return null;
  }
}