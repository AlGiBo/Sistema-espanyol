import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Eye,
  EyeOff,
  Lightbulb,
  MapPin,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { IberiaMap } from './components/IberiaMap';
import { LeaderboardView } from './components/LeaderboardView';
import { CATEGORY_LABELS, GEO_LOCATIONS, LOCATION_BY_ID } from './data/locations';
import type { GeoLocation } from './data/locations';
import type { CategoryFilter, GameMode } from './server/redisStore';
import { playTone } from './utils/sound';

type NavTab = 'play' | 'explore' | 'leaderboard';
type GamePhase = 'READY' | 'PLAYING' | 'SUMMARY';
type RoundLength = '10' | 'all';

interface RoundAnswer {
  targetId: string;
  chosenId: string | null;
  correct: boolean;
  points: number;
  elapsedMs: number;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildOptions(target: GeoLocation, pool: GeoLocation[]): GeoLocation[] {
  const sameCategory = pool.filter((l) => l.id !== target.id && l.category === target.category);
  const others = GEO_LOCATIONS.filter((l) => l.id !== target.id && l.category !== target.category);

  const picked: GeoLocation[] = [];
  for (const loc of shuffle(sameCategory)) {
    if (picked.length >= 3) break;
    picked.push(loc);
  }
  for (const loc of shuffle(others)) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.id === loc.id)) picked.push(loc);
  }

  return shuffle([target, ...picked]);
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('play');

  // Game configuration
  const [mode, setMode] = useState<GameMode>('quiz');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [roundLength, setRoundLength] = useState<RoundLength>('10');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Active game state
  const [phase, setPhase] = useState<GamePhase>('READY');
  const [queue, setQueue] = useState<GeoLocation[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [options, setOptions] = useState<GeoLocation[]>([]);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answers, setAnswers] = useState<RoundAnswer[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [showHint, setShowHint] = useState(false);

  // Per-question feedback state
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    chosenId: string | null;
    targetId: string;
    points: number;
  } | null>(null);

  // Summary / Redis submission state
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('relleu_player_name') || '';
    } catch {
      return '';
    }
  });
  const [submittingScore, setSubmittingScore] = useState(false);
  const [savedRank, setSavedRank] = useState<{ rank: number; entryId: string; storage: 'redis' | 'memory' } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [summaryFocusId, setSummaryFocusId] = useState<string | null>(null);

  // Explore state
  const [exploreCategory, setExploreCategory] = useState<CategoryFilter>('all');
  const [selectedExploreId, setSelectedExploreId] = useState<string | null>('pirineus');
  const [showAllLabels, setShowAllLabels] = useState<boolean>(false);

  // Timers
  const gameStartRef = useRef<number>(0);
  const questionStartRef = useRef<number>(0);
  const advanceTimerRef = useRef<number | null>(null);

  const filteredPool = useMemo(() => {
    if (category === 'all') return GEO_LOCATIONS;
    return GEO_LOCATIONS.filter((l) => l.category === category);
  }, [category]);

  const explorePool = useMemo(() => {
    if (exploreCategory === 'all') return GEO_LOCATIONS;
    return GEO_LOCATIONS.filter((l) => l.category === exploreCategory);
  }, [exploreCategory]);

  const currentTarget = phase === 'PLAYING' ? queue[currentIndex] ?? null : null;

  // Live game timer
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - gameStartRef.current);
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  // Cleanup pending auto-advance timeout on unmount
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  const clearPendingAdvance = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  const startNewGame = useCallback(
    (overrideMode?: GameMode, overrideCategory?: CategoryFilter) => {
      clearPendingAdvance();
      const activeMode = overrideMode ?? mode;
      const activeCategory = overrideCategory ?? category;
      const pool =
        activeCategory === 'all'
          ? GEO_LOCATIONS
          : GEO_LOCATIONS.filter((l) => l.category === activeCategory);

      const shuffled = shuffle(pool);
      const count = roundLength === '10' ? Math.min(10, shuffled.length) : shuffled.length;
      const selectedQueue = shuffled.slice(0, count);

      setMode(activeMode);
      setCategory(activeCategory);
      setQueue(selectedQueue);
      setCurrentIndex(0);
      setOptions(activeMode === 'quiz' && selectedQueue[0] ? buildOptions(selectedQueue[0], pool) : []);
      setScore(0);
      setStreak(0);
      setAnswers([]);
      setFeedback(null);
      setShowHint(false);
      setElapsedMs(0);
      setSavedRank(null);
      setSubmitError(null);
      setSummaryFocusId(null);

      const now = Date.now();
      gameStartRef.current = now;
      questionStartRef.current = now;
      setPhase('PLAYING');
      setActiveTab('play');
      playTone('tap', soundEnabled);
    },
    [category, mode, roundLength, soundEnabled]
  );

  const advanceQuestion = useCallback(
    (nextIndex: number, activeQueue: GeoLocation[], activeMode: GameMode, activePool: GeoLocation[]) => {
      clearPendingAdvance();
      if (nextIndex >= activeQueue.length) {
        setElapsedMs(Date.now() - gameStartRef.current);
        setFeedback(null);
        setPhase('SUMMARY');
        playTone('finish', soundEnabled);
        return;
      }

      const nextTarget = activeQueue[nextIndex];
      setCurrentIndex(nextIndex);
      setFeedback(null);
      setShowHint(false);
      if (activeMode === 'quiz' && nextTarget) {
        setOptions(buildOptions(nextTarget, activePool));
      }
      questionStartRef.current = Date.now();
    },
    [soundEnabled]
  );

  const handleAnswer = useCallback(
    (chosen: GeoLocation | null) => {
      if (phase !== 'PLAYING' || !currentTarget || feedback) return;

      const qElapsed = Math.max(150, Date.now() - questionStartRef.current);
      const isCorrect = Boolean(chosen && chosen.id === currentTarget.id);

      let earned = 0;
      let nextStreak = 0;
      if (isCorrect) {
        nextStreak = streak + 1;
        const speedBonus = Math.max(0, Math.round((1 - Math.min(qElapsed, 5000) / 5000) * 50));
        const streakBonus = Math.min(100, (nextStreak - 1) * 20);
        earned = 100 + speedBonus + streakBonus;
        playTone('correct', soundEnabled);
      } else {
        nextStreak = 0;
        playTone('wrong', soundEnabled);
      }

      setScore((prev) => prev + earned);
      setStreak(nextStreak);
      setAnswers((prev) => [
        ...prev,
        {
          targetId: currentTarget.id,
          chosenId: chosen?.id ?? null,
          correct: isCorrect,
          points: earned,
          elapsedMs: qElapsed,
        },
      ]);
      setFeedback({
        correct: isCorrect,
        chosenId: chosen?.id ?? null,
        targetId: currentTarget.id,
        points: earned,
      });

      const delay = isCorrect ? 620 : 1250;
      advanceTimerRef.current = window.setTimeout(() => {
        advanceQuestion(currentIndex + 1, queue, mode, filteredPool);
      }, delay);
    },
    [advanceQuestion, currentIndex, currentTarget, feedback, filteredPool, mode, phase, queue, soundEnabled, streak]
  );

  // Desktop keyboard shortcuts (1-4 for options, Enter/Space to skip feedback wait)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'play' || phase !== 'PLAYING') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (feedback && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        advanceQuestion(currentIndex + 1, queue, mode, filteredPool);
        return;
      }

      if (!feedback && mode === 'quiz') {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < options.length) {
          e.preventDefault();
          handleAnswer(options[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, advanceQuestion, currentIndex, feedback, filteredPool, handleAnswer, mode, options, phase, queue]);

  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = playerName.trim();
    if (!trimmed) {
      setSubmitError('Escriu el teu nom per desar la puntuació.');
      return;
    }

    setSubmittingScore(true);
    setSubmitError(null);
    try {
      try {
        localStorage.setItem('relleu_player_name', trimmed);
      } catch {
        // Ignore storage restrictions
      }

      const correctCount = answers.filter((a) => a.correct).length;
      const res = await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: trimmed,
          mode,
          category,
          score,
          correctCount,
          totalCount: queue.length,
          durationMs: Math.max(500, Math.round(elapsedMs)),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'No s’ha pogut desar la puntuació.');
        return;
      }

      setSavedRank({
        rank: data.rank,
        entryId: data.entry.id,
        storage: data.storage,
      });
    } catch {
      setSubmitError('Error de connexió amb el servidor.');
    } finally {
      setSubmittingScore(false);
    }
  };

  const correctCount = useMemo(() => answers.filter((a) => a.correct).length, [answers]);
  const missedAnswers = useMemo(() => answers.filter((a) => !a.correct), [answers]);
  const selectedExplore = selectedExploreId ? LOCATION_BY_ID.get(selectedExploreId) ?? null : null;

  const progressPct =
    phase === 'PLAYING' && queue.length > 0
      ? Math.round(((currentIndex + (feedback ? 1 : 0)) / queue.length) * 100)
      : 0;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      {/* Strict 3-Zone Minimalist Top Bar (56px, <=15% mobile height) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-element wordmark */}
          <button
            type="button"
            onClick={() => {
              clearPendingAdvance();
              setActiveTab('play');
              setPhase('READY');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Relleu
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
            {(
              [
                { id: 'play', label: 'Jugar' },
                { id: 'explore', label: 'Explorar' },
                { id: 'leaderboard', label: 'Rànquing' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== 'play') clearPendingAdvance();
                    setActiveTab(item.id);
                  }}
                  className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#1D4ED8] font-semibold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#1D4ED8]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary contextual action */}
          <div className="flex items-center shrink-0">
            {activeTab === 'play' && phase === 'PLAYING' ? (
              <button
                type="button"
                onClick={() => startNewGame()}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reiniciar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startNewGame()}
                className="min-h-[38px] px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Partida ràpida
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {activeTab === 'leaderboard' && (
          <LeaderboardView
            highlightEntryId={savedRank?.entryId ?? null}
            onStartPlay={() => {
              setActiveTab('play');
              setPhase('READY');
            }}
          />
        )}

        {activeTab === 'explore' && (
          <div className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-6 grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-4 sm:gap-6 items-stretch">
            {/* Map Canvas */}
            <div className="bg-white border border-slate-200 rounded-2xl p-2 sm:p-3 flex flex-col min-h-[300px] sm:min-h-[440px]">
              <div className="flex items-center justify-between gap-2 px-1 pb-2">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(['all', 'relleu', 'rius', 'costes'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setExploreCategory(cat)}
                      className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        exploreCategory === cat
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllLabels((v) => !v)}
                  className="min-h-[36px] px-3 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {showAllLabels ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showAllLabels ? 'Amagar noms' : 'Tots els noms'}</span>
                </button>
              </div>

              <div className="flex-1 min-h-0 aspect-[1000/720] w-full">
                <IberiaMap
                  interactionMode="explore"
                  candidates={explorePool}
                  selectedExploreId={selectedExploreId}
                  showAllLabels={showAllLabels}
                  onSelectLocation={(loc) => {
                    setSelectedExploreId(loc.id);
                    playTone('tap', soundEnabled);
                  }}
                />
              </div>
            </div>

            {/* Study Inspector */}
            <aside className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col min-h-0 max-h-[680px]">
              {selectedExplore ? (
                <div className="pb-4 border-b border-slate-100">
                  <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                    <span>{CATEGORY_LABELS[selectedExplore.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span>Mapa físic</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                    {selectedExplore.name}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                    {selectedExplore.hint}
                  </p>
                </div>
              ) : (
                <div className="pb-4 border-b border-slate-100">
                  <h2 className="font-display text-lg font-bold text-slate-900">Explora el mapa</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Toca qualsevol punt, serralada o riu per veure’n el nom.
                  </p>
                </div>
              )}

              <div className="mt-3 flex-1 overflow-y-auto divide-y divide-slate-100 pr-1">
                {explorePool.map((loc) => {
                  const active = loc.id === selectedExploreId;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        setSelectedExploreId(loc.id);
                        playTone('tap', soundEnabled);
                      }}
                      className={`w-full min-h-[44px] px-2.5 py-2 text-left flex items-center justify-between gap-2 rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-50 text-[#1D4ED8] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm truncate">{loc.name}</span>
                      <span className="text-xs text-slate-400 shrink-0">
                        {CATEGORY_LABELS[loc.category]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'play' && (
          <div className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-6 grid grid-cols-1 lg:grid-cols-[1.58fr_1fr] gap-3 sm:gap-6 items-stretch">
            {/* Interactive Map Column */}
            <div className="bg-white border border-slate-200 rounded-2xl p-2 sm:p-3 flex flex-col justify-center">
              {/* Mobile-only compact live HUD above map during play */}
              {phase === 'PLAYING' && currentTarget && (
                <div className="lg:hidden px-1 pb-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {currentIndex + 1}/{queue.length}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#1D4ED8]">{score} pts</span>
                      {streak >= 2 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-semibold">×{streak}</span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums">{formatSeconds(elapsedMs)}</span>
                      <button
                        type="button"
                        onClick={() => setSoundEnabled((s) => !s)}
                        aria-label={soundEnabled ? 'Silenciar so' : 'Activar so'}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1D4ED8] transition-all duration-200"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="w-full aspect-[1000/720] max-h-[54dvh] lg:max-h-[76dvh]">
                <IberiaMap
                  interactionMode={
                    phase === 'PLAYING'
                      ? mode === 'map'
                        ? 'map-pick'
                        : 'quiz'
                      : 'explore'
                  }
                  candidates={filteredPool}
                  targetId={
                    phase === 'PLAYING' && mode === 'quiz' ? currentTarget?.id ?? null : null
                  }
                  revealedId={
                    phase === 'PLAYING'
                      ? feedback?.targetId ?? null
                      : phase === 'SUMMARY'
                        ? summaryFocusId
                        : null
                  }
                  wrongId={
                    phase === 'PLAYING' && feedback && !feedback.correct
                      ? feedback.chosenId
                      : null
                  }
                  selectedExploreId={phase === 'READY' ? null : summaryFocusId}
                  locked={phase !== 'PLAYING' || mode !== 'map' || Boolean(feedback)}
                  onSelectLocation={(loc) => {
                    if (phase === 'PLAYING' && mode === 'map' && !feedback) {
                      handleAnswer(loc);
                    }
                  }}
                />
              </div>
            </div>

            {/* Right / Bottom Touch Control Column */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
              {/* STATE 1: READY / CONFIGURE */}
              {phase === 'READY' && (
                <div className="flex flex-col h-full justify-between gap-5">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                      Geografia física al detall
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-500">
                      Identifica serralades, rius, costes i illes d’Espanya amb resposta instantània.
                    </p>

                    {/* Mode Selection */}
                    <div className="mt-5">
                      <span className="block text-xs font-medium text-slate-500 mb-2">
                        Mode de joc
                      </span>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setMode('quiz')}
                          className={`min-h-[82px] p-3.5 text-left rounded-xl border transition-all cursor-pointer ${
                            mode === 'quiz'
                              ? 'border-[#1D4ED8] bg-blue-50/50 ring-1 ring-[#1D4ED8]'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <Compass className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                            <span>4 opcions</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500 leading-snug">
                            Tria el nom de la ubicació assenyalada.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMode('map')}
                          className={`min-h-[82px] p-3.5 text-left rounded-xl border transition-all cursor-pointer ${
                            mode === 'map'
                              ? 'border-[#1D4ED8] bg-blue-50/50 ring-1 ring-[#1D4ED8]'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <MapPin className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                            <span>Al mapa</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500 leading-snug">
                            Et diem el nom i toques el punt exacte.
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* Category Filter */}
                    <div className="mt-5">
                      <span className="block text-xs font-medium text-slate-500 mb-2">
                        Contingut
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'all', label: 'Tot', count: 31 },
                            { id: 'relleu', label: 'Relleu', count: 12 },
                            { id: 'rius', label: 'Rius', count: 9 },
                            { id: 'costes', label: 'Costes i illes', count: 10 },
                          ] as const
                        ).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategory(cat.id)}
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
                              category === cat.id
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="text-xs sm:text-sm font-medium truncate">
                              {cat.label}
                            </span>
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                category === cat.id ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              {cat.count}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Round Length + Sound */}
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setRoundLength('10')}
                          className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            roundLength === '10'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          10 preguntes
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoundLength('all')}
                          className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            roundLength === 'all'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Totes ({filteredPool.length})
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSoundEnabled((s) => !s)}
                        aria-label={soundEnabled ? 'Silenciar so' : 'Activar so'}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Primary Start Button */}
                  <button
                    type="button"
                    onClick={() => startNewGame()}
                    className="w-full min-h-[52px] rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] text-white text-sm sm:text-base font-semibold transition-all cursor-pointer"
                  >
                    Començar partida
                  </button>
                </div>
              )}

              {/* STATE 2: PLAYING */}
              {phase === 'PLAYING' && currentTarget && (
                <div className="flex flex-col h-full justify-between gap-4">
                  {/* Desktop HUD */}
                  <div className="hidden lg:block pb-4 border-b border-slate-100">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {currentIndex + 1}/{queue.length}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#1D4ED8]">{score} pts</span>
                        {streak >= 2 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 font-semibold">Ratxa ×{streak}</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums">{formatSeconds(elapsedMs)}</span>
                        <button
                          type="button"
                          onClick={() => setSoundEnabled((s) => !s)}
                          aria-label={soundEnabled ? 'Silenciar so' : 'Activar so'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1D4ED8] transition-all duration-200"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Mode 1: 4 Options */}
                  {mode === 'quiz' && (
                    <div className="flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                          <span>Quina ubicació s’assenyala?</span>
                          <span aria-hidden="true">·</span>
                          <span>{CATEGORY_LABELS[currentTarget.category]}</span>
                        </div>

                        {feedback && (
                          <div
                            className={`mt-2 text-xs font-semibold flex items-center gap-1.5 ${
                              feedback.correct ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {feedback.correct ? (
                              <>
                                <Check className="w-4 h-4 shrink-0" />
                                <span className="font-mono tabular-nums">
                                  Correcte · +{feedback.points} pts
                                </span>
                              </>
                            ) : (
                              <>
                                <X className="w-4 h-4 shrink-0" />
                                <span>Era {currentTarget.name}</span>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
                        {options.map((opt, idx) => {
                          const isTarget = opt.id === currentTarget.id;
                          const isChosen = feedback?.chosenId === opt.id;

                          let btnClass =
                            'border-slate-200 bg-white text-slate-900 hover:border-slate-400 active:scale-[0.98]';
                          if (feedback) {
                            if (isTarget) {
                              btnClass = 'border-emerald-600 bg-emerald-50 text-emerald-900';
                            } else if (isChosen && !feedback.correct) {
                              btnClass = 'border-red-500 bg-red-50 text-red-900';
                            } else {
                              btnClass = 'border-slate-100 bg-slate-50 text-slate-400';
                            }
                          }

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={Boolean(feedback)}
                              onClick={() => handleAnswer(opt)}
                              className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer disabled:cursor-default ${btnClass}`}
                            >
                              <span className="text-sm font-semibold leading-tight">
                                {opt.name}
                              </span>
                              <span className="shrink-0 flex items-center">
                                {feedback && isTarget ? (
                                  <Check className="w-4 h-4 text-emerald-700" />
                                ) : feedback && isChosen && !feedback.correct ? (
                                  <X className="w-4 h-4 text-red-600" />
                                ) : (
                                  <span className="hidden lg:inline font-mono text-xs text-slate-400 tabular-nums">
                                    {idx + 1}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Mode 2: Tap on Map (Reverse mode) */}
                  {mode === 'map' && (
                    <div className="flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                          <span>Toca al mapa</span>
                          <span aria-hidden="true">·</span>
                          <span>{CATEGORY_LABELS[currentTarget.category]}</span>
                        </div>
                        <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                          {currentTarget.name}
                        </h2>

                        {showHint && !feedback && (
                          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                            {currentTarget.hint}
                          </p>
                        )}

                        {feedback && (
                          <div
                            className={`mt-3 p-3 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                              feedback.correct
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-800'
                            }`}
                          >
                            {feedback.correct ? (
                              <>
                                <Check className="w-4 h-4 shrink-0" />
                                <span className="font-mono tabular-nums">
                                  Encertat · +{feedback.points} pts
                                </span>
                              </>
                            ) : (
                              <>
                                <X className="w-4 h-4 shrink-0" />
                                <span>
                                  {feedback.chosenId
                                    ? `Has tocat ${LOCATION_BY_ID.get(feedback.chosenId)?.name ?? 'un altre punt'}`
                                    : 'Pregunta saltada'}
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={showHint || Boolean(feedback)}
                          onClick={() => setShowHint(true)}
                          className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-default"
                        >
                          <Lightbulb className="w-4 h-4" />
                          <span>Pista</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(feedback)}
                          onClick={() => handleAnswer(null)}
                          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-45 transition-colors cursor-pointer disabled:cursor-default"
                        >
                          Saltar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STATE 3: SUMMARY & REDIS LEADERBOARD SUBMISSION */}
              {phase === 'SUMMARY' && (
                <div className="flex flex-col h-full justify-between gap-5">
                  <div>
                    <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <span>Partida completada</span>
                      <span aria-hidden="true">·</span>
                      <span>{mode === 'quiz' ? '4 opcions' : 'Al mapa'}</span>
                    </div>

                    <div className="mt-2 flex items-baseline gap-3">
                      <span className="font-mono text-4xl font-bold tracking-tight text-slate-900 tabular-nums">
                        {score}
                      </span>
                      <span className="text-sm font-medium text-slate-500">punts</span>
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-sm text-slate-600 font-mono tabular-nums">
                      <span>
                        {correctCount}/{queue.length} encerts
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span>{Math.round((correctCount / Math.max(1, queue.length)) * 100)}%</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span>{formatSeconds(elapsedMs)}</span>
                    </div>

                    {/* Save to Redis Form */}
                    <div className="mt-5 pt-5 border-t border-slate-100">
                      {!savedRank ? (
                        <form onSubmit={handleSaveScore} className="space-y-2.5">
                          <label
                            htmlFor="player-name"
                            className="block text-xs font-medium text-slate-600"
                          >
                            Desa la puntuació al rànquing
                          </label>
                          <div className="flex gap-2">
                            <input
                              id="player-name"
                              type="text"
                              maxLength={24}
                              autoComplete="nickname"
                              placeholder="El teu nom..."
                              value={playerName}
                              onChange={(e) => setPlayerName(e.target.value)}
                              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                            />
                            <button
                              type="submit"
                              disabled={submittingScore}
                              className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            >
                              {submittingScore ? 'Desant...' : 'Desar'}
                            </button>
                          </div>
                          {submitError && (
                            <p className="text-xs text-red-600 font-medium">{submitError}</p>
                          )}
                        </form>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                          <div className="text-sm text-emerald-900">
                            <span className="font-semibold">
                              Posició #{savedRank.rank} desada
                            </span>
                            <span className="block text-xs text-emerald-700">
                              {savedRank.storage === 'redis'
                                ? 'Guardat al marcador Redis'
                                : 'Guardat al marcador del servidor'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab('leaderboard')}
                            className="min-h-[38px] px-3 rounded-lg bg-white border border-emerald-200 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trophy className="w-3.5 h-3.5" />
                            <span>Veure rànquing</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Quick Review of Missed Locations */}
                    {missedAnswers.length > 0 && (
                      <div className="mt-5 pt-4 border-t border-slate-100">
                        <span className="block text-xs font-medium text-slate-500 mb-2">
                          Per repassar (toca per veure al mapa)
                        </span>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                          {missedAnswers.map((ans) => {
                            const loc = LOCATION_BY_ID.get(ans.targetId);
                            if (!loc) return null;
                            const focused = summaryFocusId === loc.id;
                            return (
                              <button
                                key={loc.id}
                                type="button"
                                onClick={() => setSummaryFocusId(loc.id)}
                                className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg text-left text-xs sm:text-sm flex items-center justify-between transition-colors cursor-pointer ${
                                  focused
                                    ? 'bg-emerald-50 text-emerald-900 font-semibold'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="truncate">{loc.name}</span>
                                <span className="text-xs text-slate-400 shrink-0">
                                  {CATEGORY_LABELS[loc.category]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Replay Actions */}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Tornar a jugar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('READY')}
                      className="min-h-[48px] px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Canviar mode
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
