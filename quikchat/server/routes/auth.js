import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';
import Redis from 'redis';

const router = express.Router();
const redis = Redis.createClient({ url: process.env.REDIS_URL });
redis.connect();

// Register
router.post('/register', async (req, res, next) => {
  try {
    const { username, email, password } = req.body;

    // Validation
    if (!username || !email || !password) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_fields",
          title: "Missing Required Fields",
          detail: "Username, email, and password are required"
        }]
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_password",
          title: "Invalid Password",
          detail: "Password must be at least 8 characters long"
        }]
      });
    }

    if (username.length > 50) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_username",
          title: "Invalid Username",
          detail: "Username must be 50 characters or fewer"
        }]
      });
    }

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Create user
    const result = await pool.query(
      'INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id, username, email',
      [username, email, passwordHash]
    );

    const user = result.rows[0];

    // Generate tokens
    const accessToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '8h' }
    );

    const refreshToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    // Store refresh token in database
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
    await pool.query(
      'INSERT INTO sessions (user_id, refresh_token, expires_at) VALUES ($1, $2, $3)',
      [user.id, refreshToken, expiresAt]
    );

    // Set refresh token as httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.status(201).json({
      data: {
        user,
        accessToken
      }
    });
  } catch (error) {
    next(error);
  }
});

// Login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_credentials",
          title: "Missing Credentials",
          detail: "Email and password are required"
        }]
      });
    }

    // Find user
    const result = await pool.query('SELECT id, username, email, password_hash FROM users WHERE email = $1', [email]);
    
    if (result.rows.length === 0) {
      return res.status(401).json({
        errors: [{
          status: "401",
          code: "invalid_credentials",
          title: "Invalid Credentials",
          detail: "Email or password is incorrect"
        }]
      });
    }

    const user = result.rows[0];

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({
        errors: [{
          status: "401",
          code: "invalid_credentials",
          title: "Invalid Credentials",
          detail: "Email or password is incorrect"
        }]
      });
    }

    // Generate tokens
    const accessToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '8h' }
    );

    const refreshToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    // Store refresh token
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await pool.query(
      'INSERT INTO sessions (user_id, refresh_token, expires_at) VALUES ($1, $2, $3)',
      [user.id, refreshToken, expiresAt]
    );

    // Set refresh token cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    // Remove password_hash from response
    const { password_hash, ...userWithoutPassword } = user;

    res.json({
      data: {
        user: userWithoutPassword,
        accessToken
      }
    });
  } catch (error) {
    next(error);
  }
});

// Refresh token
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.cookies;

    if (!refreshToken) {
      return res.status(401).json({
        errors: [{
          status: "401",
          code: "missing_refresh_token",
          title: "Missing Refresh Token",
          detail: "Refresh token is required"
        }]
      });
    }

    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    // Check if refresh token exists in database and is not expired
    const sessionResult = await pool.query(
      'SELECT * FROM sessions WHERE refresh_token = $1 AND expires_at > NOW()',
      [refreshToken]
    );

    if (sessionResult.rows.length === 0) {
      return res.status(401).json({
        errors: [{
          status: "401",
          code: "invalid_refresh_token",
          title: "Invalid Refresh Token",
          detail: "Refresh token is invalid or expired"
        }]
      });
    }

    // Get user
    const userResult = await pool.query('SELECT id, username, email FROM users WHERE id = $1', [decoded.userId]);
    if (userResult.rows.length === 0) {
      return res.status(401).json({
        errors: [{
          status: "401",
          code: "user_not_found",
          title: "User Not Found",
          detail: "User associated with token not found"
        }]
      });
    }

    const user = userResult.rows[0];

    // Generate new tokens
    const newAccessToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '8h' }
    );

    const newRefreshToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    // Update refresh token in database (sliding window)
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await pool.query(
      'UPDATE sessions SET refresh_token = $1, expires_at = $2 WHERE refresh_token = $3',
      [newRefreshToken, newExpiresAt, refreshToken]
    );

    // Set new refresh token cookie
    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({
      data: {
        user,
        accessToken: newAccessToken
      }
    });
  } catch (error) {
    next(error);
  }
});

// Logout
router.post('/logout', authenticateToken, async (req, res, next) => {
  try {
    const { refreshToken } = req.cookies;

    if (refreshToken) {
      // Remove refresh token from database
      await pool.query('DELETE FROM sessions WHERE refresh_token = $1', [refreshToken]);
    }

    // Clear refresh token cookie
    res.clearCookie('refreshToken');

    res.json({
      data: {
        message: 'Logged out successfully'
      }
    });
  } catch (error) {
    next(error);
  }
});

// Password reset request
router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_email",
          title: "Missing Email",
          detail: "Email is required"
        }]
      });
    }

    // Check if user exists
    const result = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    
    if (result.rows.length === 0) {
      // Don't reveal if email exists or not
      return res.json({
        data: {
          message: 'If an account with that email exists, a password reset code has been sent'
        }
      });
    }

    const userId = result.rows[0].id;

    // Generate OTP (6 digits)
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Store OTP in Redis with 10 minute expiration
    await redis.setEx(`password_reset:${userId}`, 600, otp);

    // In production, send OTP via email. For now, log it.
    console.log(`Password reset OTP for user ${userId}: ${otp}`);

    res.json({
      data: {
        message: 'If an account with that email exists, a password reset code has been sent'
      }
    });
  } catch (error) {
    next(error);
  }
});

// Reset password with OTP
router.post('/reset-password', async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "missing_fields",
          title: "Missing Fields",
          detail: "Email, OTP, and new password are required"
        }]
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_password",
          title: "Invalid Password",
          detail: "Password must be at least 8 characters long"
        }]
      });
    }

    // Find user
    const userResult = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    
    if (userResult.rows.length === 0) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_reset",
          title: "Invalid Reset",
          detail: "Invalid email or OTP"
        }]
      });
    }

    const userId = userResult.rows[0].id;

    // Verify OTP
    const storedOtp = await redis.get(`password_reset:${userId}`);
    
    if (!storedOtp || storedOtp !== otp) {
      return res.status(400).json({
        errors: [{
          status: "400",
          code: "invalid_otp",
          title: "Invalid OTP",
          detail: "OTP is invalid or expired"
        }]
      });
    }

    // Hash new password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(newPassword, saltRounds);

    // Update password
    await pool.query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [passwordHash, userId]);

    // Delete OTP
    await redis.del(`password_reset:${userId}`);

    // Invalidate all sessions for this user
    await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId]);

    res.json({
      data: {
        message: 'Password reset successfully'
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;