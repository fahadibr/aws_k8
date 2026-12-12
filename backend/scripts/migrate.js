require('dotenv').config();

const fs = require('node:fs/promises');
const path = require('node:path');
const { loadRuntimeSecrets } = require('../src/runtime-secrets');

async function main() {
  await loadRuntimeSecrets();
  const { pool } = require('../src/db');
  try {
    const schema = await fs.readFile(path.join(__dirname, '../db/schema.sql'), 'utf8');
    await pool.query(schema);
    console.log('Database schema is ready.');
  } finally {
    await pool.end();
  }
}

main()
  .catch((error) => {
    console.error('Database migration failed:', error.message);
    process.exitCode = 1;
  });
