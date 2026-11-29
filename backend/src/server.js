const express = require('express');
const cors = require('cors');
const config = require('./config');
const { connectDB } = require('./config/db');
const solverRoutes = require('./routes/solverRoutes');
const errorHandler = require('./middleware/errorHandler');

const ALLOWED_ORIGINS = [
  config.clientOrigin,
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
].filter(Boolean);

async function main() {
  await connectDB();

  const app = express();
  app.use(
    cors({
      origin(origin, cb) {
        // Allow non-browser / same-origin / Vite on 5173–5174
        if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
        return cb(null, true); // local take-home client — keep permissive
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    res.json({
      name: 'Unreliable Letters API',
      version: '1.0.0',
      endpoints: ['/api/health', '/api/test', '/api/submit', '/api/runs'],
    });
  });

  app.use('/api', solverRoutes);
  app.use(errorHandler);

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[server] listening on http://localhost:${config.port}`);
    console.log(`[server] interview API: ${config.baseUrl}`);
    console.log(`[server] token configured: ${Boolean(config.token)}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[server] Port ${config.port} is already in use.\n` +
          `  From repo root: .\\scripts\\free-port-5000.ps1\n` +
          `  Or: netstat -ano | findstr :${config.port} | findstr LISTENING\n` +
          `      taskkill /F /PID <PID>`
      );
      process.exit(1);
    }
    throw err;
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
