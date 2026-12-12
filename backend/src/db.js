const { Pool } = require('pg');
const fs = require('node:fs');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be configured');
}

function databaseSslConfig() {
  if (process.env.DATABASE_SSL !== 'true') return false;

  const ca = process.env.DATABASE_SSL_CA
    || (process.env.DATABASE_SSL_CA_FILE
      ? fs.readFileSync(process.env.DATABASE_SSL_CA_FILE, 'utf8')
      : undefined);

  return { rejectUnauthorized: true, ...(ca ? { ca } : {}) };
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: databaseSslConfig(),
  max: Number.parseInt(process.env.DB_POOL_MAX || '10', 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message);
});

module.exports = { pool };
