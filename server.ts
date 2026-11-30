import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RedisLeaderboardStore, validateScoreSubmission } from './src/server/redisStore.ts';
import type { GameMode } from './src/server/redisStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const store = new RedisLeaderboardStore(process.env.REDIS_URL);

// Simple per-IP sliding window rate limiter for score submissions
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 25;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateLimitBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storage: store.isRedisConnected() ? 'redis' : 'memory',
    });
  });

  app.get('/api/leaderboard', async (req, res) => {
    try {
      const modeParam = typeof req.query.mode === 'string' ? req.query.mode : 'all';
      const mode: 'all' | GameMode =
        modeParam === 'quiz' || modeParam === 'map' ? modeParam : 'all';
      const limitParam = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
      const limit = Number.isFinite(limitParam) ? limitParam : 20;

      const data = await store.getLeaderboard(mode, limit);
      res.json(data);
    } catch {
      res.status(500).json({ error: 'No s’ha pogut carregar el rànquing.' });
    }
  });

  app.post('/api/scores', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({ error: 'Massa enviaments seguits. Espera uns segons.' });
      return;
    }

    const validation = validateScoreSubmission(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    try {
      const result = await store.addScore(validation.data);
      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: 'No s’ha pogut desar la puntuació.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1d', index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Relleu server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
