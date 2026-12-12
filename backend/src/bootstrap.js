require('dotenv').config();

const { loadRuntimeSecrets } = require('./runtime-secrets');

loadRuntimeSecrets()
  .then(() => require('./server'))
  .catch((error) => {
    console.error('Backend startup failed while loading runtime secrets:', error.message);
    process.exit(1);
  });
