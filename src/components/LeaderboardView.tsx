import React, { useEffect, useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/locations';
import type { CategoryFilter, GameMode, LeaderboardEntry } from '../server/redisStore';

interface LeaderboardViewProps {
  highlightEntryId?: string | null;
  onStartPlay: () => void;
}

type ModeTab = 'all' | GameMode;

function formatDuration(ms: number): string {
  const sec = ms / 1000;
  return `${sec.toFixed(1)}s`;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  highlightEntryId,
  onStartPlay,
}) => {
  const [modeTab, setModeTab] = useState<ModeTab>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [totalGames, setTotalGames] = useState(0);
  const [storage, setStorage] = useState<'redis' | 'memory' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBoard = async (selectedMode: ModeTab) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/leaderboard?mode=${selectedMode}&limit=25`);
      if (!res.ok) throw new Error('Error de xarxa');
      const data = await res.json();
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setTotalGames(typeof data.totalGames === 'number' ? data.totalGames : 0);
      setStorage(data.storage === 'redis' ? 'redis' : 'memory');
    } catch {
      setError('No s’ha pogut carregar el rànquing ara mateix.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBoard(modeTab);
  }, [modeTab]);

  return (
    <section className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Rànquing
          </h1>
          <p className="mt-1 text-sm text-slate-500 flex items-center gap-2 flex-wrap">
            <span className="tabular-nums">{totalGames} partides registrades</span>
            {storage && (
              <>
                <span aria-hidden="true">·</span>
                <span>{storage === 'redis' ? 'Redis actiu' : 'Memòria local (Redis preparat)'}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'all', label: 'Tots' },
                { id: 'quiz', label: '4 opcions' },
                { id: 'map', label: 'Al mapa' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeTab(tab.id)}
                className={`min-h-[38px] px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  modeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fetchBoard(modeTab)}
            aria-label="Actualitzar rànquing"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => fetchBoard(modeTab)}
            className="px-3 py-1.5 rounded-lg bg-white text-red-700 font-semibold border border-red-200 hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {!error && loading && entries.length === 0 && (
        <div className="mt-8 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-14 rounded-xl bg-white border border-slate-200/70 animate-pulse"
            />
          ))}
        </div>
      )}

      {!error && !loading && entries.length === 0 && (
        <div className="mt-10 bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Trophy className="w-6 h-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
            Encara no hi ha puntuacions
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">
            Completa una partida ràpida i desa el teu resultat per estrenar el marcador.
          </p>
          <button
            type="button"
            onClick={onStartPlay}
            className="mt-6 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            Començar a jugar
          </button>
        </div>
      )}

      {!error && entries.length > 0 && (
        <div className="mt-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-[44px_1fr_auto] sm:grid-cols-[52px_1fr_110px_88px_92px] items-center px-4 py-3 text-xs font-medium text-slate-500 border-b border-slate-100 bg-slate-50/70">
            <span>#</span>
            <span>Jugador</span>
            <span className="hidden sm:block">Mode</span>
            <span className="hidden sm:block text-right">Temps</span>
            <span className="text-right">Punts</span>
          </div>

          <ul className="divide-y divide-slate-100">
            {entries.map((entry, idx) => {
              const isHighlighted = highlightEntryId === entry.id;
              return (
                <li
                  key={entry.id}
                  className={`grid grid-cols-[44px_1fr_auto] sm:grid-cols-[52px_1fr_110px_88px_92px] items-center px-4 py-3.5 transition-colors ${
                    isHighlighted ? 'bg-blue-50/70' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <span
                    className={`font-mono text-sm tabular-nums font-semibold ${
                      idx === 0
                        ? 'text-amber-600'
                        : idx === 1
                          ? 'text-slate-500'
                          : idx === 2
                            ? 'text-amber-800'
                            : 'text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  <div className="min-w-0 pr-3">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {entry.playerName}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono tabular-nums">
                        {entry.correctCount}/{entry.totalCount} ({entry.accuracy}%)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_LABELS[entry.category as CategoryFilter] ?? 'Tot'}</span>
                      <span className="sm:hidden" aria-hidden="true">·</span>
                      <span className="sm:hidden font-mono tabular-nums">
                        {formatDuration(entry.durationMs)}
                      </span>
                    </div>
                  </div>

                  <span className="hidden sm:block text-xs text-slate-600 whitespace-nowrap">
                    {entry.mode === 'quiz' ? '4 opcions' : 'Al mapa'}
                  </span>

                  <span className="hidden sm:block text-right font-mono text-xs text-slate-500 tabular-nums">
                    {formatDuration(entry.durationMs)}
                  </span>

                  <span className="text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {entry.score}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};
