import React, { useMemo, useState } from 'react';
import { GEO_LOCATIONS } from '../data/locations';
import type { GeoLocation } from '../data/locations';

export interface IberiaMapProps {
  /** Mode controls interactivity and what is visually highlighted */
  interactionMode: 'quiz' | 'map-pick' | 'explore';
  /** Candidate locations currently active for tapping (in map-pick or explore) */
  candidates: GeoLocation[];
  /** Currently questioned location (highlighted in quiz mode, hidden until feedback in map-pick) */
  targetId?: string | null;
  /** Location tapped by the player in map-pick mode (for wrong feedback) */
  wrongId?: string | null;
  /** Location confirmed correct or revealed */
  revealedId?: string | null;
  /** Selected location in explore mode */
  selectedExploreId?: string | null;
  /** Show all names in explore mode */
  showAllLabels?: boolean;
  /** Disable map clicks during transition */
  locked?: boolean;
  /** Called when the user taps a location on the map */
  onSelectLocation?: (location: GeoLocation) => void;
}

// Accurate minimalist coastline of the Iberian Peninsula (1000x720 viewBox)
const IBERIA_COAST_PATH =
  'M 132 132 L 154 88 L 198 66 L 266 74 L 348 76 L 434 86 L 512 96 L 560 110 L 656 122 L 764 144 L 804 160 L 792 174 L 788 190 L 758 224 L 712 260 L 676 286 L 694 294 L 664 304 L 642 346 L 626 392 L 636 426 L 614 466 L 640 490 L 604 522 L 564 568 L 490 610 L 420 626 L 372 650 L 322 666 L 298 656 L 278 618 L 246 586 L 200 578 L 132 586 L 146 540 L 128 464 L 114 446 L 132 426 L 142 354 L 152 272 L 146 212 Z';

const FRANCE_BORDER_LAND =
  'M 512 96 L 538 20 L 980 20 L 980 96 L 910 86 L 838 92 L 802 126 L 804 160 L 764 144 L 656 122 L 560 110 Z';

const MOROCCO_LAND =
  'M 268 720 L 296 690 L 346 686 L 404 696 L 478 706 L 568 694 L 618 720 Z';

const PORTUGAL_BORDER =
  'M 150 198 L 204 204 L 248 206 L 284 234 L 254 316 L 246 408 L 224 492 L 202 578';

const PYRENEES_BORDER =
  'M 512 96 L 580 114 L 672 132 L 770 150 L 804 160';

function getLabelPlacement(x: number, y: number): { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' } {
  if (x > 740) return { dx: -14, dy: -14, anchor: 'end' };
  if (x < 210) return { dx: 14, dy: -14, anchor: 'start' };
  if (y < 100) return { dx: 0, dy: 26, anchor: 'middle' };
  return { dx: 0, dy: -18, anchor: 'middle' };
}

export const IberiaMap: React.FC<IberiaMapProps> = ({
  interactionMode,
  candidates,
  targetId,
  wrongId,
  revealedId,
  selectedExploreId,
  showAllLabels = false,
  locked = false,
  onSelectLocation,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const candidateIds = useMemo(() => new Set(candidates.map((c) => c.id)), [candidates]);

  const basins = useMemo(() => GEO_LOCATIONS.filter((l) => l.kind === 'basin'), []);
  const mountains = useMemo(() => GEO_LOCATIONS.filter((l) => l.kind === 'mountain'), []);
  const rivers = useMemo(() => GEO_LOCATIONS.filter((l) => l.kind === 'river'), []);
  const islands = useMemo(() => GEO_LOCATIONS.filter((l) => l.kind === 'islands'), []);

  const canTapLocation = (loc: GeoLocation) => {
    if (locked || !onSelectLocation) return false;
    if (interactionMode === 'explore') return true;
    if (interactionMode === 'map-pick') return candidateIds.has(loc.id);
    return false;
  };

  const getVisualState = (id: string): 'revealed' | 'wrong' | 'target' | 'selected' | 'hover' | 'idle' => {
    if (revealedId === id) return 'revealed';
    if (wrongId === id) return 'wrong';
    if (interactionMode === 'quiz' && targetId === id) return 'target';
    if (interactionMode === 'explore' && selectedExploreId === id) return 'selected';
    if (hoveredId === id && (interactionMode === 'map-pick' || interactionMode === 'explore')) return 'hover';
    return 'idle';
  };

  // Fallback tap handler: if user taps slightly next to a node in map-pick mode, snap to nearest candidate within 48 SVG units
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (interactionMode !== 'map-pick' || locked || !onSelectLocation) return;
    const targetEl = e.target as Element | null;
    if (targetEl?.closest('[data-loc-id]')) return;

    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const x = ((e.clientX - rect.left) / rect.width) * 1000;
    const y = ((e.clientY - rect.top) / rect.height) * 720;

    let closest: GeoLocation | null = null;
    let bestDist = 52;
    for (const loc of candidates) {
      const dx = loc.anchor[0] - x;
      const dy = loc.anchor[1] - y;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        closest = loc;
      }
    }
    if (closest) {
      onSelectLocation(closest);
    }
  };

  // Determine which floating callout labels to render
  const activeLabels = useMemo(() => {
    const items: Array<{ loc: GeoLocation; tone: 'emerald' | 'crimson' | 'cobalt' }> = [];
    if (revealedId) {
      const loc = GEO_LOCATIONS.find((l) => l.id === revealedId);
      if (loc) items.push({ loc, tone: 'emerald' });
    }
    if (wrongId && wrongId !== revealedId) {
      const loc = GEO_LOCATIONS.find((l) => l.id === wrongId);
      if (loc) items.push({ loc, tone: 'crimson' });
    }
    if (interactionMode === 'explore' && selectedExploreId && !showAllLabels) {
      const loc = GEO_LOCATIONS.find((l) => l.id === selectedExploreId);
      if (loc) items.push({ loc, tone: 'cobalt' });
    }
    return items;
  }, [revealedId, wrongId, interactionMode, selectedExploreId, showAllLabels]);

  return (
    <div className="relative w-full h-full flex items-center justify-center select-none">
      <svg
        viewBox="0 0 1000 720"
        className="w-full h-full max-h-full block touch-manipulation"
        role="img"
        aria-label="Mapa físic interactiu de la península Ibèrica, Illes Balears i Illes Canàries"
        onClick={handleSvgClick}
      >
        <defs>
          <pattern id="subtle-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#94B8D8" strokeWidth="0.5" strokeOpacity="0.28" />
          </pattern>
        </defs>

        {/* Sea canvas */}
        <rect x="0" y="0" width="1000" height="720" rx="16" fill="#DCEBF7" />
        <rect x="0" y="0" width="1000" height="720" rx="16" fill="url(#subtle-grid)" />

        {/* Surrounding land (France & Morocco) */}
        <path d={FRANCE_BORDER_LAND} fill="#E9ECEF" stroke="#94A3B8" strokeWidth="1.2" strokeLinejoin="round" />
        <path d={MOROCCO_LAND} fill="#E9ECEF" stroke="#94A3B8" strokeWidth="1.2" strokeLinejoin="round" />

        {/* Iberian Peninsula landmass */}
        <path
          d={IBERIA_COAST_PATH}
          fill="#F4EEDF"
          stroke="#475569"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Country borders (subtle dashed cartographic lines) */}
        <path
          d={PORTUGAL_BORDER}
          fill="none"
          stroke="#7C8594"
          strokeWidth="1.4"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />
        <path
          d={PYRENEES_BORDER}
          fill="none"
          stroke="#7C8594"
          strokeWidth="1.2"
          strokeDasharray="3 4"
          strokeLinecap="round"
        />

        {/* Canary Islands inset box */}
        <g>
          <rect
            x="646"
            y="542"
            width="334"
            height="158"
            rx="10"
            fill="#CFE3F4"
            stroke="#64748B"
            strokeWidth="1.4"
          />
        </g>

        {/* 1. Plateaus & Depressions (basins) */}
        {basins.map((loc) => {
          const state = getVisualState(loc.id);
          const clickable = canTapLocation(loc);
          const fill =
            state === 'revealed'
              ? 'rgba(5, 150, 105, 0.28)'
              : state === 'wrong'
                ? 'rgba(220, 38, 38, 0.24)'
                : state === 'target' || state === 'selected'
                  ? 'rgba(29, 78, 216, 0.22)'
                  : state === 'hover'
                    ? 'rgba(29, 78, 216, 0.13)'
                    : 'rgba(180, 165, 130, 0.14)';
          const stroke =
            state === 'revealed'
              ? '#059669'
              : state === 'wrong'
                ? '#DC2626'
                : state === 'target' || state === 'selected'
                  ? '#1D4ED8'
                  : state === 'hover'
                    ? '#3B82F6'
                    : 'rgba(120, 108, 84, 0.32)';

          return (
            <g
              key={loc.id}
              data-loc-id={loc.id}
              className={clickable ? 'cursor-pointer' : undefined}
              onClick={() => clickable && onSelectLocation?.(loc)}
              onMouseEnter={() => clickable && setHoveredId(loc.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === loc.id ? null : prev))}
            >
              {loc.paths?.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={state === 'idle' ? 1 : 2.2}
                  strokeDasharray={state === 'idle' ? '3 4' : '5 3'}
                  strokeLinejoin="round"
                  className="transition-colors duration-150"
                />
              ))}
            </g>
          );
        })}

        {/* 2. Mountain Ranges */}
        {mountains.map((loc) => {
          const state = getVisualState(loc.id);
          const clickable = canTapLocation(loc);
          const fill =
            state === 'revealed'
              ? '#059669'
              : state === 'wrong'
                ? '#DC2626'
                : state === 'target' || state === 'selected'
                  ? '#1D4ED8'
                  : state === 'hover'
                    ? '#475569'
                    : '#A1937F';
          const stroke =
            state === 'revealed'
              ? '#065F46'
              : state === 'wrong'
                ? '#991B1B'
                : state === 'target' || state === 'selected'
                  ? '#1E3A8A'
                  : '#756857';

          return (
            <g
              key={loc.id}
              data-loc-id={loc.id}
              className={clickable ? 'cursor-pointer' : undefined}
              onClick={() => clickable && onSelectLocation?.(loc)}
              onMouseEnter={() => clickable && setHoveredId(loc.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === loc.id ? null : prev))}
            >
              {loc.paths?.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill={fill}
                  fillOpacity={state === 'idle' ? 0.72 : 0.92}
                  stroke={stroke}
                  strokeWidth={state === 'idle' ? 1.2 : 2.4}
                  strokeLinejoin="round"
                  className="transition-colors duration-150"
                />
              ))}
              {loc.peak && (
                <polygon
                  points={`${loc.peak[0]},${loc.peak[1] - 8} ${loc.peak[0] - 7},${loc.peak[1] + 5} ${loc.peak[0] + 7},${loc.peak[1] + 5}`}
                  fill={state === 'idle' ? '#334155' : '#FFFFFF'}
                  stroke={state === 'idle' ? 'none' : '#0F172A'}
                  strokeWidth={state === 'idle' ? 0 : 1}
                />
              )}
            </g>
          );
        })}

        {/* 3. Islands (Balears & Canàries) */}
        {islands.map((loc) => {
          const state = getVisualState(loc.id);
          const clickable = canTapLocation(loc);
          const fill =
            state === 'revealed'
              ? '#10B981'
              : state === 'wrong'
                ? '#EF4444'
                : state === 'target' || state === 'selected'
                  ? '#2563EB'
                  : state === 'hover'
                    ? '#93C5FD'
                    : '#D9DFB8';
          const stroke =
            state === 'revealed'
              ? '#065F46'
              : state === 'wrong'
                ? '#991B1B'
                : state === 'target' || state === 'selected'
                  ? '#1E3A8A'
                  : '#475569';

          return (
            <g
              key={loc.id}
              data-loc-id={loc.id}
              className={clickable ? 'cursor-pointer' : undefined}
              onClick={() => clickable && onSelectLocation?.(loc)}
              onMouseEnter={() => clickable && setHoveredId(loc.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === loc.id ? null : prev))}
            >
              {/* Generous invisible hitbox for archipelago */}
              {loc.id === 'illes-canaries' ? (
                <rect x="648" y="544" width="330" height="154" fill="transparent" />
              ) : (
                <rect x="704" y="320" width="174" height="148" fill="transparent" />
              )}
              {loc.paths?.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={state === 'idle' ? 1.5 : 2.4}
                  strokeLinejoin="round"
                  className="transition-colors duration-150"
                />
              ))}
              {loc.peak && (
                <polygon
                  points={`${loc.peak[0]},${loc.peak[1] - 7} ${loc.peak[0] - 6},${loc.peak[1] + 5} ${loc.peak[0] + 6},${loc.peak[1] + 5}`}
                  fill={state === 'idle' ? '#334155' : '#FFFFFF'}
                />
              )}
            </g>
          );
        })}

        {/* 4. Rivers */}
        {rivers.map((loc) => {
          const state = getVisualState(loc.id);
          const clickable = canTapLocation(loc);
          const stroke =
            state === 'revealed'
              ? '#059669'
              : state === 'wrong'
                ? '#DC2626'
                : state === 'target' || state === 'selected'
                  ? '#1D4ED8'
                  : state === 'hover'
                    ? '#2563EB'
                    : '#4A8BD6';

          return (
            <g
              key={loc.id}
              data-loc-id={loc.id}
              className={clickable ? 'cursor-pointer' : undefined}
              onClick={() => clickable && onSelectLocation?.(loc)}
              onMouseEnter={() => clickable && setHoveredId(loc.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === loc.id ? null : prev))}
            >
              {/* Invisible thick touch hitbox for rivers */}
              {loc.paths?.map((d, idx) => (
                <path
                  key={`hit-${idx}`}
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="26"
                  strokeLinecap="round"
                />
              ))}
              {/* Outer glow when highlighted */}
              {state !== 'idle' &&
                loc.paths?.map((d, idx) => (
                  <path
                    key={`halo-${idx}`}
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeOpacity="0.28"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                ))}
              {/* Visible river stroke */}
              {loc.paths?.map((d, idx) => (
                <path
                  key={`line-${idx}`}
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={state === 'idle' ? 2.6 : 5.2}
                  strokeLinecap="round"
                  className="transition-all duration-150"
                />
              ))}
            </g>
          );
        })}

        {/* 5. Interactive Target Nodes (for map-pick & explore, plus highlighted beacon for quiz mode) */}
        {GEO_LOCATIONS.map((loc) => {
          const state = getVisualState(loc.id);
          const clickable = canTapLocation(loc);
          const isCandidate = candidateIds.has(loc.id);

          const shouldShowNode =
            state !== 'idle' ||
            (interactionMode === 'map-pick' && isCandidate) ||
            (interactionMode === 'explore' && isCandidate);

          if (!shouldShowNode) return null;

          const [cx, cy] = loc.anchor;
          const isHighlighted = state === 'target' || state === 'revealed' || state === 'wrong' || state === 'selected';
          const fill =
            state === 'revealed'
              ? '#059669'
              : state === 'wrong'
                ? '#DC2626'
                : state === 'target' || state === 'selected'
                  ? '#1D4ED8'
                  : state === 'hover'
                    ? '#1D4ED8'
                    : '#FFFFFF';
          const ringColor =
            state === 'revealed'
              ? '#059669'
              : state === 'wrong'
                ? '#DC2626'
                : '#1D4ED8';

          return (
            <g
              key={`node-${loc.id}`}
              data-loc-id={loc.id}
              className={clickable ? 'cursor-pointer' : undefined}
              onClick={() => clickable && onSelectLocation?.(loc)}
              onMouseEnter={() => clickable && setHoveredId(loc.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === loc.id ? null : prev))}
            >
              {/* Generous invisible touch circle (>=44px equivalent on mobile) */}
              {clickable && <circle cx={cx} cy={cy} r="24" fill="transparent" />}

              {/* Animated beacon ring for active target */}
              {state === 'target' && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="16"
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="3"
                  className="animate-target-ring"
                />
              )}

              {/* Subtle outer halo on active states */}
              {isHighlighted && (
                <circle cx={cx} cy={cy} r="14" fill={ringColor} fillOpacity="0.18" />
              )}

              {/* Main node dot */}
              <circle
                cx={cx}
                cy={cy}
                r={isHighlighted ? 9 : state === 'hover' ? 8.5 : 6.5}
                fill={fill}
                stroke={isHighlighted ? '#FFFFFF' : '#0F172A'}
                strokeWidth={isHighlighted ? 2.8 : 2}
                className="transition-all duration-150"
              />
            </g>
          );
        })}

        {/* 6. Explore mode: Show all labels toggle */}
        {interactionMode === 'explore' &&
          showAllLabels &&
          candidates.map((loc) => {
            const [cx, cy] = loc.anchor;
            const isSel = selectedExploreId === loc.id;
            return (
              <g key={`all-lbl-${loc.id}`} className="pointer-events-none">
                <text
                  x={cx}
                  y={cy - 12}
                  textAnchor="middle"
                  className="text-[11px] font-semibold"
                  fill={isSel ? '#1D4ED8' : '#0F172A'}
                  stroke="#FFFFFF"
                  strokeWidth="3.2"
                  paintOrder="stroke"
                >
                  {loc.name}
                </text>
              </g>
            );
          })}

        {/* 7. Contextual floating callout labels (feedback & selection) */}
        {activeLabels.map(({ loc, tone }) => {
          const [cx, cy] = loc.anchor;
          const place = getLabelPlacement(cx, cy);
          const tx = cx + place.dx;
          const ty = cy + place.dy;
          const bg =
            tone === 'emerald' ? '#059669' : tone === 'crimson' ? '#DC2626' : '#0F172A';
          const charWidth = 7.4;
          const boxWidth = Math.max(84, loc.name.length * charWidth + 22);
          const boxX =
            place.anchor === 'middle'
              ? tx - boxWidth / 2
              : place.anchor === 'start'
                ? tx - 8
                : tx - boxWidth + 8;
          const clampedX = Math.max(12, Math.min(1000 - boxWidth - 12, boxX));
          const clampedY = Math.max(14, Math.min(682, ty - 20));

          return (
            <g key={`callout-${loc.id}-${tone}`} className="pointer-events-none animate-pop-in">
              <rect
                x={clampedX}
                y={clampedY}
                width={boxWidth}
                height="28"
                rx="7"
                fill={bg}
              />
              <text
                x={clampedX + boxWidth / 2}
                y={clampedY + 18}
                textAnchor="middle"
                fill="#FFFFFF"
                className="text-[13px] font-semibold"
              >
                {loc.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
