import React, { useState } from 'react';
import {
  BIOME_ORDER,
  BIOMES,
  getBiomeGemUnlockCost,
  getStageStars,
} from '../game/progression';
import type { BiomeConfig, BiomeId, SaveData } from '../game/types';
import { StudioModalBackdrop } from './StudioModalBackdrop';

type StageFilter = 'all' | 'unlocked' | 'new';

const getGripBadge = (biome: BiomeConfig): { label: string; className: string } => {
  switch (biome.id) {
    case 'snow':
      return { label: 'جليدي', className: 'border-cyan-300/45 bg-cyan-500/20 text-cyan-200' };
    case 'forest':
      return { label: 'طين زلق', className: 'border-sky-400/40 bg-sky-500/20 text-sky-200' };
    case 'kurdistan':
      return { label: 'جبلي صخري', className: 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200' };
    case 'dubai':
      return { label: 'طريق سريع', className: 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200' };
    case 'cairo':
      return { label: 'صحراء ملكية', className: 'border-amber-400/45 bg-amber-500/20 text-amber-200' };
    case 'volcano':
      return { label: 'حمم وبازلت', className: 'border-orange-400/45 bg-orange-500/20 text-orange-200' };
    case 'tokyo':
      return { label: 'نيون ممطر', className: 'border-rose-400/45 bg-rose-500/20 text-rose-200' };
    case 'desert':
    case 'baghdad':
      return { label: 'طريق رملي', className: 'border-amber-400/40 bg-amber-500/20 text-amber-200' };
    default:
      return { label: 'تماسك عالي', className: 'border-emerald-400/35 bg-emerald-500/20 text-emerald-200' };
  }
};

interface StageSelectModalProps {
  save: SaveData;
  onSelectBiome: (biomeId: BiomeId) => void;
  onUnlockBiomeWithGems: (biomeId: BiomeId) => void;
  onStartSelected: () => void;
  onClose: () => void;
}

const StarRating: React.FC<{ stars: 0 | 1 | 2 | 3 }> = ({ stars }) => (
  <div
    className="flex items-center gap-0.5 rounded-md border border-white/15 bg-[#080D15]/88 px-1.5 py-0.5"
    aria-label={`${stars} من 3 نجوم`}
  >
    {[1, 2, 3].map((idx) => {
      const earned = idx <= stars;
      return (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          className={`h-3 w-3 ${
            earned ? 'text-amber-400 drop-shadow-[0_0_4px_rgba(251,191,36,0.75)]' : 'text-slate-600'
          }`}
          fill={earned ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth={earned ? '1.2' : '2'}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 2.5l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.35l-5.8 3.05 1.1-6.47-4.7-4.58 6.5-.95L12 2.5z"
          />
        </svg>
      );
    })}
  </div>
);

const WorldPreviewArt: React.FC<{ biomeId: BiomeId; locked: boolean }> = ({ biomeId, locked }) => {
  const b = BIOMES[biomeId];
  return (
    <svg
      viewBox="0 0 320 112"
      className={`h-[82px] w-full object-cover sm:h-[94px] ${locked ? 'opacity-45 saturate-50' : ''}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`sky-${biomeId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={b.skyTop} />
          <stop offset="62%" stopColor={b.skyMid} />
          <stop offset="100%" stopColor={b.skyHorizon} />
        </linearGradient>
        <linearGradient id={`fade-${biomeId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#090F18" stopOpacity="0" />
          <stop offset="100%" stopColor="#090F18" stopOpacity="0.65" />
        </linearGradient>
      </defs>
      <rect width="320" height="112" fill={`url(#sky-${biomeId})`} />
      <circle cx={biomeId === 'baghdad' ? 210 : 254} cy={biomeId === 'baghdad' ? 32 : 26} r="24" fill={b.sunGlow} />
      <circle
        cx={biomeId === 'baghdad' ? 210 : 254}
        cy={biomeId === 'baghdad' ? 32 : 26}
        r="11"
        fill={b.sunColor}
        opacity={biomeId === 'forest' ? 0.55 : 0.96}
      />

      {biomeId === 'baghdad' ? (
        <>
          <g fill="#5E2B32">
            <rect x="30" y="48" width="40" height="38" />
            <path d="M32 48 Q50 22 68 48 Z" fill="#D99B38" />
            <rect x="22" y="30" width="5" height="56" />
            <path d="M22 30 L24.5 19 L27 30 Z" fill="#FBBF24" />
            <rect x="128" y="54" width="48" height="32" />
            <path d="M132 54 Q152 30 172 54 Z" fill="#EAB308" />
            <rect x="180" y="36" width="6" height="50" />
            <path d="M180 36 L183 23 L186 36 Z" fill="#FDE047" />
          </g>
          <rect x="0" y="78" width="320" height="16" fill="#9A4533" opacity="0.88" />
          <g stroke="#29331B" strokeWidth="3.2" strokeLinecap="round" fill="none">
            <path d="M268 94 Q264 72 270 52" />
            <path d="M270 52 Q256 48 248 56 M270 52 Q284 48 292 57" strokeWidth="2.2" />
          </g>
        </>
      ) : biomeId === 'dubai' ? (
        <>
          <g fill="#1F2344">
            <rect x="16" y="44" width="24" height="48" />
            <rect x="46" y="34" width="26" height="58" />
            <rect x="182" y="40" width="26" height="52" />
            <rect x="264" y="38" width="30" height="54" />
            <path d="M130 92 L130 60 L135 60 L135 42 L139 42 L139 24 L142 6 L145 24 L145 42 L149 42 L149 60 L154 60 L154 92 Z" fill="#2A3463" />
          </g>
          <g fill="#38BDF8" opacity="0.85">
            <rect x="140" y="28" width="4" height="2" />
            <rect x="137" y="46" width="10" height="2" />
          </g>
          <path d="M0 88 Q160 76 320 88 L320 112 L0 112 Z" fill="#2D3748" />
        </>
      ) : biomeId === 'kurdistan' ? (
        <>
          <path d="M0 84 L44 28 L92 68 L152 18 L216 66 L272 30 L320 74 L320 112 L0 112 Z" fill={b.farMountain} />
          <path d="M152 18 L168 37 L152 32 L138 38 Z" fill="#FFFFFF" opacity="0.96" />
          <path d="M0 90 Q80 58 160 76 T320 76 L320 112 L0 112 Z" fill={b.nearRidge} />
        </>
      ) : (
        <>
          <path d="M0 84 L48 36 L96 72 L156 26 L218 72 L268 40 L320 76 L320 112 L0 112 Z" fill={b.farMountain} />
          <path d="M0 90 Q75 60 155 80 T320 78 L320 112 L0 112 Z" fill={b.nearRidge} />
        </>
      )}

      {biomeId === 'cairo' && (
        <g>
          <polygon points="36,92 86,44 102,92" fill="#6D361B" />
          <polygon points="86,44 102,92 142,92" fill="#D98A3A" />
          <polygon points="108,92 178,24 198,92" fill="#7D3E1F" />
          <polygon points="178,24 198,92 252,92" fill="#F2B862" />
          <polygon points="222,92 268,48 282,92" fill="#683219" />
          <polygon points="268,48 282,92 314,92" fill="#D88334" />
        </g>
      )}

      {biomeId === 'volcano' && (
        <g>
          <circle cx="176" cy="30" r="32" fill="rgba(249, 115, 22, 0.34)" />
          <path d="M98 96 L160 28 L176 34 L192 28 L272 96 Z" fill="#1F0D11" />
          <path d="M172 34 Q158 60 144 92" fill="none" stroke="#F97316" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M180 34 Q198 58 214 92" fill="none" stroke="#FDBA74" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {biomeId === 'tokyo' && (
        <g>
          <path d="M74 92 Q132 58 152 34 L174 34 Q194 58 252 92 Z" fill="#1B1D47" />
          <path d="M152 34 L174 34 L192 54 L178 49 L163 56 L148 49 L134 54 Z" fill="#F4EEFF" opacity="0.88" />
          <rect x="20" y="42" width="24" height="52" fill="#0F152D" />
          <rect x="22" y="40" width="20" height="2.5" fill="#F43F5E" />
          <rect x="246" y="36" width="28" height="58" fill="#111834" />
          <rect x="248" y="34" width="24" height="2.5" fill="#EC4899" />
          <path d="M210 92 L222 22 L234 92" fill="none" stroke="#EF4444" strokeWidth="2.8" />
        </g>
      )}

      <path d="M0 94 Q110 80 220 92 T320 90 L320 112 L0 112 Z" fill={b.dirtTop} />
      <path d="M0 94 Q110 80 220 92 T320 90" fill="none" stroke={b.grassTop} strokeWidth="6" />
      <rect width="320" height="112" fill={`url(#fade-${biomeId})`} />
    </svg>
  );
};

export const StageSelectModal: React.FC<StageSelectModalProps> = ({
  save,
  onSelectBiome,
  onUnlockBiomeWithGems,
  onStartSelected,
  onClose,
}) => {
  const [filter, setFilter] = useState<StageFilter>('all');
  const totalStars = BIOME_ORDER.reduce((sum, id) => sum + getStageStars(save, id), 0);
  const maxStars = BIOME_ORDER.length * 3;
  const newWorldCount = BIOME_ORDER.filter((id) => BIOMES[id].isNew).length;

  const visibleBiomes = BIOME_ORDER.filter((id) => {
    if (filter === 'unlocked') return save.unlockedBiomes.includes(id);
    if (filter === 'new') return Boolean(BIOMES[id].isNew);
    return true;
  });

  const activeBiome = BIOMES[save.selectedBiome];

  return (
    <StudioModalBackdrop
      ariaLabel="اختيار المرحلة والعالم"
      testId="stage-select-modal"
      accent="amber"
    >
      <div className="carbon-panel racing-modal-enter relative flex max-h-[92dvh] w-full max-w-[860px] flex-col overflow-hidden rounded-2xl border border-amber-400/32 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-sky-400"
          aria-hidden="true"
        />

        {/* Compact Top Bar with Inline Filters */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#090F18]/92 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <h2 className="anime-skew rounded-md border border-amber-400/55 bg-amber-500/18 px-2.5 py-0.5 font-display text-sm font-black text-white sm:text-base">
              <span className="anime-unskew block">خرائط السباق</span>
            </h2>
            <span className="font-mono-num rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-300" dir="ltr">
              ★ {totalStars}/{maxStars}
            </span>
            <span className="font-mono-num rounded-md border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-black text-cyan-200" dir="ltr">
              ♦ {save.gems}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              className="flex items-center gap-0.5 rounded-xl border border-white/12 bg-[#070B12] p-0.5"
              role="tablist"
              aria-label="تصفية الخرائط"
            >
              {(
                [
                  { id: 'all', label: `الكل (${BIOME_ORDER.length})` },
                  { id: 'new', label: `جديد (${newWorldCount})` },
                  { id: 'unlocked', label: `مفتوح (${save.unlockedBiomes.length})` },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`stage-filter-${tab.id}`}
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[26px] rounded-lg px-2 py-0.5 text-[10px] font-black transition-all sm:px-2.5 sm:text-[11px] ${
                      active
                        ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:bg-white/6 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المراحل"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/6 text-slate-200 transition-all hover:border-amber-400/60 hover:text-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Horizontal Snap-Scrolling Racing Track Card Deck */}
        <div className="modal-scroll flex flex-1 snap-x snap-mandatory items-center gap-2.5 overflow-x-auto px-3 py-3 sm:gap-3 sm:px-4">
          {visibleBiomes.map((id, idx) => {
            const b = BIOMES[id];
            const unlocked = save.unlockedBiomes.includes(id);
            const completed = save.completedBiomes.includes(id);
            const selected = save.selectedBiome === id;
            const best = save.bestByBiome[id] ?? 0;
            const progressPct = Math.min(100, Math.round((best / b.stageLengthMeters) * 100));
            const stars = getStageStars(save, id);
            const gripBadge = getGripBadge(b);
            const gemCost = getBiomeGemUnlockCost(id);
            const canUnlockWithGems = !unlocked && save.gems >= gemCost;

            return (
              <div
                key={id}
                data-testid={`stage-card-${id}`}
                style={{ animationDelay: `${Math.min(idx * 35, 220)}ms` }}
                onClick={() => {
                  if (unlocked) onSelectBiome(id);
                }}
                className={`carbon-subcard card-stagger relative flex w-[212px] shrink-0 snap-center flex-col overflow-hidden rounded-xl border transition-all sm:w-[232px] ${
                  selected
                    ? 'scale-[1.01] border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.3)]'
                    : unlocked
                      ? 'cursor-pointer border-white/14 hover:border-sky-400/55'
                      : 'border-white/10 opacity-95'
                }`}
              >
                {/* Top Colored Track Accent Line */}
                <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: b.accentHex }} />

                {/* Track Panorama Art */}
                <div className="relative">
                  <WorldPreviewArt biomeId={id} locked={!unlocked} />

                  <div className="absolute inset-x-2 top-1.5 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      <span className="rounded bg-[#080D15]/90 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-white">
                        #{b.stageNumber}
                      </span>
                      {b.isNew && (
                        <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[9px] font-black text-white shadow">
                          جديد
                        </span>
                      )}
                    </div>
                    <StarRating stars={stars} />
                  </div>

                  <div className="absolute inset-x-2 bottom-1.5 flex items-center justify-between gap-1">
                    <span className={`rounded border px-1.5 py-0.5 text-[9px] font-black ${gripBadge.className}`}>
                      {gripBadge.label}
                    </span>
                    <span className="font-mono-num rounded bg-[#080D15]/88 px-1.5 py-0.5 text-[10px] font-black text-amber-300" dir="ltr">
                      {b.stageLengthMeters}m
                    </span>
                  </div>

                  {!unlocked && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#070B11]/45">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-[#0B1119]/92 text-slate-200 shadow-lg">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                          <rect x="5" y="11" width="14" height="10" rx="2" />
                          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                        </svg>
                      </div>
                    </div>
                  )}
                </div>

                {/* Compact Track Card Info */}
                <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="truncate font-display text-sm font-black text-white">
                        {b.name}
                      </h3>
                      {completed && (
                        <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-black text-emerald-300">
                          ✓
                        </span>
                      )}
                    </div>

                    {/* Rewards Chips */}
                    <div className="mt-1 flex items-center gap-1 text-[9px] font-black">
                      <span className="font-mono-num rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                        +{b.completionBonus} عملة
                      </span>
                      <span className="font-mono-num rounded bg-cyan-500/18 px-1.5 py-0.5 text-cyan-200">
                        +{b.completionGems} ♦
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="mt-2">
                      <div className="mb-0.5 flex items-center justify-between font-mono-num text-[9px] font-bold text-slate-400" dir="ltr">
                        <span>{best}m</span>
                        <span>{completed ? '100%' : `${progressPct}%`}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${completed ? 100 : progressPct}%`,
                            backgroundColor: completed ? '#22C55E' : b.accentHex,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {unlocked ? (
                    <button
                      type="button"
                      data-testid={`select-stage-btn-${id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectBiome(id);
                      }}
                      className={`min-h-[30px] w-full rounded-lg px-2 py-1 text-[11px] font-black transition-all active:scale-95 ${
                        selected
                          ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow'
                          : 'border border-white/14 bg-white/8 text-white hover:bg-white/15'
                      }`}
                    >
                      {selected ? 'محددة للسباق ✓' : 'اختيار الخريطة'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid={`unlock-stage-gems-btn-${id}`}
                      disabled={!canUnlockWithGems}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUnlockBiomeWithGems(id);
                      }}
                      className={`min-h-[30px] w-full rounded-lg px-2 py-1 text-[10px] font-black transition-all active:scale-95 ${
                        canUnlockWithGems
                          ? 'bg-gradient-to-l from-cyan-400 to-sky-500 text-slate-950 shadow'
                          : 'cursor-not-allowed border border-white/10 bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      {canUnlockWithGems ? `فتح فوري · ${gemCost} ♦` : `مغلقة · ${gemCost} ♦`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Slim Bottom Launch Bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-[#080E16] px-3.5 py-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: activeBiome.accentHex }} />
            <span>{activeBiome.name}</span>
            <span className="font-mono-num text-[11px] text-amber-300" dir="ltr">
              ({activeBiome.stageLengthMeters}m)
            </span>
          </div>
          <button
            type="button"
            data-testid="start-selected-stage-btn"
            onClick={onStartSelected}
            className="btn-racing-primary inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-5 py-1 font-display text-xs font-black text-slate-950 transition-all active:scale-95 sm:text-sm"
          >
            <span>ابدأ السباق</span>
            <span>◀</span>
          </button>
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
