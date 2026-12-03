/**
 * Starts a local MongoDB for development without installing MongoDB or creating an Atlas account.
 * Data is kept in backend/.local-db (git-ignored) between restarts.
 *
 *   npm run db:local      → mongodb://127.0.0.1:27017/lumendx
 */
const fs = require('fs');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');

const dbPath = path.join(__dirname, '..', '.local-db');
fs.mkdirSync(dbPath, { recursive: true });

MongoMemoryServer.create({ instance: { port: 27017, dbPath, storageEngine: 'wiredTiger' } })
  .then((server) => {
    console.log(`Local MongoDB running at ${server.getUri()}lumendx  (data: ${dbPath})`);
    console.log('Press Ctrl+C to stop.');
    const stop = () => server.stop({ doCleanup: false }).then(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  })
  .catch((error) => {
    console.error('Could not start local MongoDB:', error.message);
    process.exit(1);
  });
