const { GetSecretValueCommand, SecretsManagerClient } = require('@aws-sdk/client-secrets-manager');

function parseJsonSecret(response, secretId) {
  if (!response.SecretString) {
    throw new Error(`Secret ${secretId} must contain a JSON SecretString`);
  }
  let value;
  try {
    value = JSON.parse(response.SecretString);
  } catch {
    throw new Error(`Secret ${secretId} must contain valid JSON`);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Secret ${secretId} must contain a JSON object`);
  }
  return value;
}

async function getSecret(client, secretId) {
  const response = await client.send(new GetSecretValueCommand({ SecretId: secretId }));
  return parseJsonSecret(response, secretId);
}

function databaseUrlFromSecret(secret) {
  if (typeof secret.DATABASE_URL === 'string' && secret.DATABASE_URL.trim()) {
    return secret.DATABASE_URL;
  }

  const { username, password } = secret;
  const host = secret.host || process.env.DATABASE_HOST;
  const database = secret.dbname || secret.database || process.env.DATABASE_NAME;
  if (!username || !password || !host || !database) {
    throw new Error('Database secret must contain DATABASE_URL or username and password; provide host via secret.host or DATABASE_HOST, and dbname via secret.dbname or DATABASE_NAME');
  }

  const url = new URL('postgresql://localhost');
  url.username = String(username);
  url.password = String(password);
  url.hostname = String(host);
  url.port = String(secret.port || 5432);
  url.pathname = `/${database}`;
  return url.toString();
}

async function loadRuntimeSecrets() {
  const databaseSecretId = process.env.DATABASE_SECRET_ID?.trim();
  const appSecretId = process.env.APP_SECRET_ID?.trim();
  if (!databaseSecretId && !appSecretId) return;

  const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION;
  const client = new SecretsManagerClient(region ? { region } : {});

  if (databaseSecretId) {
    const databaseSecret = await getSecret(client, databaseSecretId);
    process.env.DATABASE_URL = databaseUrlFromSecret(databaseSecret);
    if (process.env.DATABASE_SSL === undefined) process.env.DATABASE_SSL = 'true';
  }

  if (appSecretId) {
    const appSecret = await getSecret(client, appSecretId);
    if (typeof appSecret.JWT_SECRET !== 'string' || appSecret.JWT_SECRET.length < 32) {
      throw new Error('Application secret must include a JWT_SECRET of at least 32 characters');
    }
    process.env.JWT_SECRET = appSecret.JWT_SECRET;
    if (typeof appSecret.JWT_EXPIRES_IN === 'string') {
      process.env.JWT_EXPIRES_IN = appSecret.JWT_EXPIRES_IN;
    }
  }

  console.info('Loaded configured backend secrets from AWS Secrets Manager.');
}

module.exports = { loadRuntimeSecrets };
