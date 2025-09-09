import { pool } from '../database/init.js';

export async function createEvent(userId, type, payload) {
  try {
    await pool.query(
      'INSERT INTO events (user_id, type, payload) VALUES ($1, $2, $3)',
      [userId, type, JSON.stringify(payload)]
    );
  } catch (error) {
    console.error('Failed to create event:', error);
  }
}