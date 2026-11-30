import crypto from 'node:crypto';
import Redis from 'ioredis';

export type GameMode = 'quiz' | 'map';
export type CategoryFilter = 'all' | 'relleu' | 'rius' | 'costes';

export interface ScoreSubmission {
  playerName: string;
  mode: GameMode;
  category: CategoryFilter;
  score: number;
  correctCount: number;
  totalCount: number;
  durationMs: number;
}

export interface LeaderboardEntry extends ScoreSubmission {
  id: string;
  accuracy: number;
  createdAt: string;
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  totalGames: number;
  storage: 'redis' | 'memory';
}

const VALID_MODES = new Set<string>(['quiz', 'map']);
const VALID_CATEGORIES = new Set<string>(['all', 'relleu', 'rius', 'costes']);

export function validateScoreSubmission(raw: unknown): { ok: true; data: ScoreSubmission } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dades de puntuació no vàlides.' };
  }

  const input = raw as Record<string, unknown>;
  if (typeof input.playerName !== 'string') {
    return { ok: false, error: 'Cal indicar un nom de jugador.' };
  }

  // Strip control characters and collapse whitespace
  const playerName = input.playerName
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (playerName.length < 1 || playerName.length > 24) {
    return { ok: false, error: 'El nom ha de tenir entre 1 i 24 caràcters.' };
  }

  if (typeof input.mode !== 'string' || !VALID_MODES.has(input.mode)) {
    return { ok: false, error: 'Mode de joc no vàlid.' };
  }

  if (typeof input.category !== 'string' || !VALID_CATEGORIES.has(input.category)) {
    return { ok: false, error: 'Categoria no vàlida.' };
  }

  const score = Number(input.score);
  const correctCount = Number(input.correctCount);
  const totalCount = Number(input.totalCount);
  const durationMs = Number(input.durationMs);

  if (!Number.isInteger(score) || score < 0 || score > 25000) {
    return { ok: false, error: 'Puntuació fora de rang.' };
  }

  if (!Number.isInteger(totalCount) || totalCount < 1 || totalCount > 31) {
    return { ok: false, error: 'Nombre de preguntes no vàlid.' };
  }

  if (!Number.isInteger(correctCount) || correctCount < 0 || correctCount > totalCount) {
    return { ok: false, error: 'Nombre d’encerts no vàlid.' };
  }

  if (!Number.isInteger(durationMs) || durationMs < 200 || durationMs > 1_800_000) {
    return { ok: false, error: 'Durada de la partida no vàlida.' };
  }

  return {
    ok: true,
    data: {
      playerName,
      mode: input.mode as GameMode,
      category: input.category as CategoryFilter,
      score,
      correctCount,
      totalCount,
      durationMs,
    },
  };
}

const KEY_PREFIX = 'relleu';
const LB_KEY = (mode: 'all' | GameMode) => `${KEY_PREFIX}:lb:${mode}`;
const ENTRY_KEY = (id: string) => `${KEY_PREFIX}:entry:${id}`;
const STATS_GAMES_KEY = `${KEY_PREFIX}:stats:games`;

/**
 * Redis-backed leaderboard store using Sorted Sets (ZADD / ZREVRANGE / ZREVRANK)
 * and Hashes (HSET / HGETALL), with a seamless in-memory fallback when no local
 * Redis daemon is reachable outside Docker.
 */
export class RedisLeaderboardStore {
  private client: Redis | null = null;
  private redisReady = false;
  private memoryEntries: LeaderboardEntry[] = [];
  private memoryGamesPlayed = 0;

  constructor(redisUrl?: string) {
    const url = redisUrl?.trim();
    if (!url) {
      return;
    }

    try {
      const client = new Redis(url, {
        lazyConnect: true,
        connectTimeout: 2000,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy(times) {
          return Math.min(times * 400, 5000);
        },
      });

      client.on('ready', () => {
        if (!this.redisReady) {
          console.log('Redis leaderboard store connected');
        }
        this.redisReady = true;
      });
      client.on('end', () => {
        this.redisReady = false;
      });
      client.on('error', () => {
        this.redisReady = false;
      });

      this.client = client;
      client.connect().catch(() => {
        this.redisReady = false;
      });
    } catch {
      this.client = null;
      this.redisReady = false;
    }
  }

  isRedisConnected(): boolean {
    return Boolean(this.client && this.redisReady && this.client.status === 'ready');
  }

  async addScore(submission: ScoreSubmission): Promise<{ entry: LeaderboardEntry; rank: number; storage: 'redis' | 'memory' }> {
    const id = crypto.randomUUID();
    const accuracy = Math.round((submission.correctCount / submission.totalCount) * 100);
    const createdAt = new Date().toISOString();

    const entry: LeaderboardEntry = {
      ...submission,
      id,
      accuracy,
      createdAt,
    };

    // Tie-break score in Redis Sorted Set: higher score wins, faster duration breaks ties
    const compositeScore = entry.score + Math.max(0, 0.999999 - entry.durationMs / 10_000_000);

    if (this.isRedisConnected() && this.client) {
      try {
        const pipe = this.client.pipeline();
        pipe.hset(ENTRY_KEY(id), {
          id: entry.id,
          playerName: entry.playerName,
          mode: entry.mode,
          category: entry.category,
          score: String(entry.score),
          correctCount: String(entry.correctCount),
          totalCount: String(entry.totalCount),
          durationMs: String(entry.durationMs),
          accuracy: String(entry.accuracy),
          createdAt: entry.createdAt,
        });
        pipe.zadd(LB_KEY('all'), compositeScore, id);
        pipe.zadd(LB_KEY(entry.mode), compositeScore, id);
        pipe.incr(STATS_GAMES_KEY);
        await pipe.exec();

        const zeroBasedRank = await this.client.zrevrank(LB_KEY(entry.mode), id);
        return {
          entry,
          rank: zeroBasedRank !== null ? zeroBasedRank + 1 : 1,
          storage: 'redis',
        };
      } catch {
        this.redisReady = false;
      }
    }

    // In-memory sorted-set equivalent fallback
    this.memoryEntries.push(entry);
    this.memoryEntries.sort((a, b) => b.score - a.score || a.durationMs - b.durationMs);
    if (this.memoryEntries.length > 250) {
      this.memoryEntries.length = 250;
    }
    this.memoryGamesPlayed += 1;
    const modeList = this.memoryEntries.filter((item) => item.mode === entry.mode);
    const rankIndex = modeList.findIndex((item) => item.id === entry.id);

    return {
      entry,
      rank: rankIndex >= 0 ? rankIndex + 1 : modeList.length,
      storage: 'memory',
    };
  }

  async getLeaderboard(mode: 'all' | GameMode = 'all', limit = 20): Promise<LeaderboardResponse> {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));

    if (this.isRedisConnected() && this.client) {
      try {
        const [ids, totalGamesRaw] = await Promise.all([
          this.client.zrevrange(LB_KEY(mode), 0, safeLimit - 1),
          this.client.get(STATS_GAMES_KEY),
        ]);

        if (ids.length === 0) {
          return {
            entries: [],
            totalGames: Number(totalGamesRaw || 0),
            storage: 'redis',
          };
        }

        const pipe = this.client.pipeline();
        for (const id of ids) {
          pipe.hgetall(ENTRY_KEY(id));
        }
        const results = await pipe.exec();
        const entries: LeaderboardEntry[] = [];

        if (results) {
          for (const [err, raw] of results) {
            if (err || !raw || typeof raw !== 'object') continue;
            const data = raw as Record<string, string>;
            if (!data.id || !data.playerName) continue;
            entries.push({
              id: data.id,
              playerName: data.playerName,
              mode: (data.mode === 'map' ? 'map' : 'quiz') as GameMode,
              category: (VALID_CATEGORIES.has(data.category) ? data.category : 'all') as CategoryFilter,
              score: Number(data.score) || 0,
              correctCount: Number(data.correctCount) || 0,
              totalCount: Number(data.totalCount) || 10,
              durationMs: Number(data.durationMs) || 0,
              accuracy: Number(data.accuracy) || 0,
              createdAt: data.createdAt || new Date().toISOString(),
            });
          }
        }

        return {
          entries,
          totalGames: Number(totalGamesRaw || entries.length),
          storage: 'redis',
        };
      } catch {
        this.redisReady = false;
      }
    }

    const filtered =
      mode === 'all'
        ? this.memoryEntries
        : this.memoryEntries.filter((item) => item.mode === mode);

    return {
      entries: filtered.slice(0, safeLimit),
      totalGames: this.memoryGamesPlayed,
      storage: 'memory',
    };
  }
}
