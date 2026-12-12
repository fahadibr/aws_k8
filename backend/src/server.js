require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { getCurrentUser, login, register, requireAuth } = require('./auth');
const { pool } = require('./db');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 characters');
}

const app = express();
const port = Number.parseInt(process.env.PORT || '3000', 10);
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:8000,http://127.0.0.1:8000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.use(helmet());
app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const status = res.statusCode;
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const entry = JSON.stringify({
      time: new Date().toISOString(),
      level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
      method: req.method,
      path: req.path,
      status,
      duration_ms: Number(durationMs.toFixed(1)),
    });

    if (status >= 500) console.error(entry);
    else if (status >= 400) console.warn(entry);
    else console.info(entry);
  });
  next();
});
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
}));
app.use(express.json({ limit: '16kb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a little and try again.' },
});

// Keep liveness independent of the database; /ready checks database connectivity.
app.get('/health', (_req, res) => {
  return res.json({ status: 'ok' });
});

async function checkDatabase(_req, res, responseData = {}) {
  try {
    await pool.query('SELECT 1');
    return res.json({ status: 'ok', ...responseData });
  } catch (error) {
    console.error('Database readiness check failed:', error.message);
    return res.status(503).json({ status: 'unavailable' });
  }
}

app.get('/ready', checkDatabase);
app.get('/api/health', checkDatabase);
app.get('/health1', checkDatabase);
app.get('/api/health1', (req, res) => checkDatabase(req, res, { rollout: 'health1-check-v1' }));

app.post('/api/auth/register', authLimiter, register);
app.post('/api/auth/login', authLimiter, login);
app.get('/api/auth/me', requireAuth, getCurrentUser);

app.use((error, _req, res, _next) => {
  if (error.message === 'Origin is not allowed by CORS') {
    return res.status(403).json({ error: 'This website is not allowed to access the API.' });
  }
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  console.error('Request failed:', error.stack || error.message);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

const server = app.listen(port, () => {
  console.log(`Welcome app API listening on port ${port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
