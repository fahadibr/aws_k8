const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('./db');

const PASSWORD_MIN_LENGTH = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

function createToken(user) {
  return jwt.sign(
    { email: user.email },
    process.env.JWT_SECRET,
    { subject: String(user.id), expiresIn: process.env.JWT_EXPIRES_IN || '8h' },
  );
}

function validateCredentials(email, password) {
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return 'Enter a valid email address.';
  }
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > 72) {
    return 'Password must be 72 characters or fewer.';
  }
  return null;
}

async function register(req, res, next) {
  try {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const password = body.password;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const validationError = validateCredentials(email, password);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }
    if (!name || name.length > 80) {
      return res.status(400).json({ error: 'Name is required and must be 80 characters or fewer.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      'INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id, email, name',
      [email, name, passwordHash],
    );
    const user = result.rows[0];
    return res.status(201).json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const password = body.password;

    if (!email || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const result = await pool.query(
      'SELECT id, email, name, password_hash FROM users WHERE email = $1',
      [email],
    );
    const user = result.rows[0];
    const matches = user && await bcrypt.compare(password, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    return res.json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
}

function requireAuth(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer (.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }

  try {
    const claims = jwt.verify(match[1], process.env.JWT_SECRET);
    req.auth = { userId: claims.sub };
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

async function getCurrentUser(req, res, next) {
  try {
    const result = await pool.query(
      'SELECT id, email, name FROM users WHERE id = $1',
      [req.auth.userId],
    );
    if (!result.rowCount) {
      return res.status(401).json({ error: 'Your account could not be found. Please sign in again.' });
    }
    return res.json({ user: publicUser(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getCurrentUser, login, register, requireAuth };
