require('dotenv').config();

const bcrypt = require('bcryptjs');
const readline = require('node:readline');
const { stdin, stdout } = require('node:process');
const { loadRuntimeSecrets } = require('../src/runtime-secrets');
let pool;

function askHidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || !stdin.setRawMode) {
      reject(new Error('Run this command in an interactive terminal to enter a password safely.'));
      return;
    }

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    let value = '';
    const onData = (chunk) => {
      const key = chunk.toString('utf8');
      if (key === '\u0003') {
        cleanup();
        reject(new Error('Cancelled.'));
      } else if (key === '\r' || key === '\n') {
        cleanup();
        stdout.write('\n');
        resolve(value);
      } else if (key === '\u007f' || key === '\b') {
        value = value.slice(0, -1);
      } else if (key >= ' ' && key <= '~') {
        value += key;
      }
    };
    function cleanup() {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
    }
    stdin.on('data', onData);
  });
}

async function main() {
  await loadRuntimeSecrets();
  ({ pool } = require('../src/db'));
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage: npm run create-user -- you@example.com');
  }
  const password = await askHidden('New password (12+ characters): ');
  if (password.length < 12 || password.length > 72) {
    throw new Error('Password must be between 12 and 72 characters.');
  }
  const name = (await new Promise((resolve) => {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    rl.question('Name: ', (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  }));
  if (!name || name.length > 80) throw new Error('Name is required and must be 80 characters or fewer.');

  const passwordHash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (email, name, password_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash`,
    [email, name, passwordHash],
  );
  console.log(`Account is ready for ${email}.`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool?.end());
