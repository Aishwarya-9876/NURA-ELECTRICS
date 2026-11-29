const mongoose = require('mongoose');
const config = require('./index');

let connected = false;

async function connectDB() {
  if (!config.mongoUri) {
    console.warn('[db] MONGODB_URI not set — run history will stay in memory only');
    return false;
  }

  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 3000 });
    connected = true;
    console.log('[db] MongoDB connected');
    return true;
  } catch (err) {
    connected = false;
    console.warn('[db] MongoDB unavailable — using in-memory run store:', err.message);
    return false;
  }
}

function isDbConnected() {
  return connected && mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isDbConnected };
