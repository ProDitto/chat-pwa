import jwt from 'jsonwebtoken';
import { pool } from '../database/init.js';

export const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      errors: [{
        status: "401",
        code: "unauthorized",
        title: "Authentication Required",
        detail: "Access token is required"
      }]
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    
    // Verify user exists
    const result = await pool.query('SELECT id, username, email FROM users WHERE id = $1', [decoded.userId]);
    if (result.rows.length === 0) {
      throw new Error('User not found');
    }

    req.user = result.rows[0];
    next();
  } catch (error) {
    return res.status(403).json({
      errors: [{
        status: "403",
        code: "invalid_token",
        title: "Invalid Token",
        detail: "Access token is invalid or expired"
      }]
    });
  }
};

export const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const result = await pool.query('SELECT id, username, email FROM users WHERE id = $1', [decoded.userId]);
    if (result.rows.length > 0) {
      req.user = result.rows[0];
    }
  } catch (error) {
    // Ignore token errors for optional auth
  }
  
  next();
};