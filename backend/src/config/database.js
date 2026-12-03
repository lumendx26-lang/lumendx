const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

async function connectDatabase(attempt = 1) {
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 15000, maxPoolSize: 10 });
    console.log('MongoDB connected');
  } catch (error) {
    const delay = Math.min(30000, 2000 * attempt);
    console.error(`MongoDB connection failed (attempt ${attempt}): ${error.message}. Retrying in ${delay / 1000}s`);
    await new Promise((resolve) => setTimeout(resolve, delay));
    return connectDatabase(attempt + 1);
  }
  return mongoose.connection;
}

mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected - driver will auto-reconnect'));

module.exports = { connectDatabase };
