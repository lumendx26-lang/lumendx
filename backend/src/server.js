const env = require('./config/env');
const app = require('./app');
const { connectDatabase } = require('./config/database');

// Never crash the process on a stray async error - log it and keep serving.
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));
process.on('uncaughtException', (error) => console.error('Uncaught exception:', error));

const server = app.listen(env.port, () => {
  console.log(`LumenDx API listening on port ${env.port} (${env.nodeEnv})`);
});
server.requestTimeout = 5 * 60 * 1000; // AI analysis can take a while under rate limits

connectDatabase();
