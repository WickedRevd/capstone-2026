import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { applySecurityHeaders, createApiRouter } from './src/server/app.ts';
import { openDatabase } from './src/server/db.ts';
import { seedInitialData } from './src/server/seed.ts';
import { TicketingService } from './src/server/ticketingService.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : randomBytes(32).toString('hex');

const QR_SIGNING_SECRET =
  process.env.QR_SIGNING_SECRET && process.env.QR_SIGNING_SECRET.length >= 16
    ? process.env.QR_SIGNING_SECRET
    : randomBytes(32).toString('hex');

async function startServer(): Promise<void> {
  const dbPath = process.env.DB_PATH || path.join(__dirname, 'data', 'stagepass.db');
  const db = openDatabase(dbPath);
  const service = new TicketingService(db, {
    sessionSecret: SESSION_SECRET,
    qrSecret: QR_SIGNING_SECRET,
  });

  seedInitialData(service, QR_SIGNING_SECRET);

  // Background expiry sweeper for unpaid holds and timed waitlist offers
  const sweeper = setInterval(() => {
    try {
      service.sweepExpired();
    } catch (err) {
      console.error('Expiry sweeper error:', err);
    }
  }, 5000);
  sweeper.unref();

  const app = express();
  app.set('trust proxy', 1);
  applySecurityHeaders(app);

  app.use('/api', createApiRouter(service, { sessionSecret: SESSION_SECRET }));

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Stagepass listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
