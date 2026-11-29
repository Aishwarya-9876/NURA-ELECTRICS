require('dotenv').config();

const config = {
  port: Number(process.env.PORT) || 5000,
  token: process.env.TOKEN || '',
  baseUrl: process.env.BASE_URL || 'https://interview-api.nuraemobility.co.in',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/unreliable_letters',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  letters: 30,
  responseWaitMs: Number(process.env.RESPONSE_WAIT_MS) || 350,
  delayDrainMs: Number(process.env.DELAY_DRAIN_MS) || 900,
  finalDrainMs: Number(process.env.FINAL_DRAIN_MS) || 1500,
  preRecoveryWaitMs: Number(process.env.PRE_RECOVERY_WAIT_MS) || 700,
};

config.wsUrl = config.baseUrl.replace(/^http/, 'ws') + '/ws?token=' + encodeURIComponent(config.token);

module.exports = config;
