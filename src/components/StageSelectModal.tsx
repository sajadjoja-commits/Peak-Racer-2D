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
      return {
        label: 'سطح جليدي',
        className: 'border-cyan-300/45 bg-cyan-500/18 text-cyan-200',
      };
    case 'forest':
      return {
        label: 'موحل وزلق',
        className: 'border-sky-400/40 bg-sky-500/16 text-sky-300',
      };
    case 'kurdistan':
      return {
        label: 'طريق جبلي',
        className: 'border-emerald-400/40 bg-emerald-500/16 text-emerald-200',
      };
    case 'dubai':
      return {
        label: 'طريق سريع',
        className: 'border-indigo-400/40 bg-indigo-500/18 text-indigo-200',
      };
    case 'cairo':
      return {
        label: 'طريق ملكي رملي',
        className: 'border-amber-400/45 bg-amber-500/18 text-amber-200',
      };
    case 'volcano':
      return {
        label: 'حمم وبازلت',
        className: 'border-orange-400/45 bg-orange-500/18 text-orange-200',
      };
    case 'tokyo':
      return {
        label: 'نيون مبلل',
        className: 'border-rose-400/45 bg-rose-500/18 text-rose-200',
      };
    case 'desert':
    case 'baghdad':
      return {
        label: 'طريق رملي',
        className: 'border-amber-400/40 bg-amber-500/16 text-amber-300',
      };
    default:
      return {
        label: 'تماسك ممتاز',
        className: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
      };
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
    className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#080D15]/88 px-2 py-1"
    aria-label={`${stars} من 3 نجوم`}
  >
    {[1, 2, 3].map((idx) => {
      const earned = idx <= stars;
      return (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          className={`h-3.5 w-3.5 ${
            earned
              ? 'text-amber-400 drop-shadow-[0_0_5px_rgba(251,191,36,0.75)]'
              : 'text-slate-600'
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
      className={`h-20 w-full object-cover sm:h-24 lg:h-28 ${locked ? 'opacity-45 saturate-50' : ''}`}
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
          <stop offset="100%" stopColor="#090F18" stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <rect width="320" height="112" fill={`url(#sky-${biomeId})`} />

      {/* Sun / Moon + Atmospheric Halo */}
      <circle cx={biomeId === 'baghdad' ? 210 : 254} cy={biomeId === 'baghdad' ? 32 : 26} r="24" fill={b.sunGlow} />
      <circle
        cx={biomeId === 'baghdad' ? 210 : 254}
        cy={biomeId === 'baghdad' ? 32 : 26}
        r="11"
        fill={b.sunColor}
        opacity={biomeId === 'forest' ? 0.55 : 0.96}
      />

      {/* Soft stylized clouds for daytime worlds */}
      {(biomeId === 'highlands' || biomeId === 'kurdistan') && (
        <g fill="#FFFFFF" opacity="0.45">
          <ellipse cx="64" cy="24" rx="22" ry="7" />
          <ellipse cx="78" cy="21" rx="14" ry="8" />
          <ellipse cx="168" cy="18" rx="18" ry="6" />
          <ellipse cx="182" cy="16" rx="12" ry="7" />
        </g>
      )}

      {/* Baghdad: Golden Domes, Minarets, Tigris River Shimmer & Iraqi Palms */}
      {biomeId === 'baghdad' ? (
        <>
          <g fill="#5E2B32">
            <rect x="30" y="48" width="40" height="38" />
            <path d="M32 48 Q50 22 68 48 Z" fill="#D99B38" />
            <rect x="22" y="30" width="5" height="56" />
            <path d="M22 30 L24.5 19 L27 30 Z" fill="#FBBF24" />
            <rect x="74" y="36" width="5" height="50" />
            <path d="M74 36 L76.5 25 L79 36 Z" fill="#FBBF24" />
            <rect x="128" y="54" width="48" height="32" />
            <path d="M132 54 Q152 30 172 54 Z" fill="#EAB308" />
            <rect x="180" y="36" width="6" height="50" />
            <path d="M180 36 L183 23 L186 36 Z" fill="#FDE047" />
          </g>
          {/* Tigris River shimmering ribbon */}
          <rect x="0" y="78" width="320" height="16" fill="#9A4533" opacity="0.88" />
          <g stroke="#FDE68A" strokeWidth="1.5" opacity="0.78">
            <line x1="184" y1="82" x2="240" y2="82" />
            <line x1="196" y1="86" x2="230" y2="86" />
            <line x1="48" y1="84" x2="94" y2="84" />
          </g>
          {/* Palm silhouettes */}
          <g stroke="#29331B" strokeWidth="3.2" strokeLinecap="round" fill="none">
            <path d="M268 94 Q264 72 270 52" />
            <path d="M270 52 Q256 48 248 56 M270 52 Q284 48 292 57 M270 52 Q266 39 256 42 M270 52 Q279 40 286 45" strokeWidth="2.2" />
            <path d="M106 94 Q110 74 104 58" />
            <path d="M104 58 Q92 54 87 62 M104 58 Q116 54 122 61" strokeWidth="2" />
          </g>
        </>
      ) : biomeId === 'dubai' ? (
        <>
          {/* Dubai Twilight Skyline + Burj Khalifa Spire */}
          <g fill="#1F2344">
            <rect x="16" y="44" width="24" height="48" />
            <rect x="46" y="34" width="26" height="58" />
            <rect x="78" y="50" width="22" height="42" />
            <rect x="182" y="40" width="26" height="52" />
            <rect x="214" y="48" width="24" height="44" />
            <rect x="264" y="38" width="30" height="54" />
            <path d="M130 92 L130 60 L135 60 L135 42 L139 42 L139 24 L142 6 L145 24 L145 42 L149 42 L149 60 L154 60 L154 92 Z" fill="#2A3463" />
          </g>
          {/* Glowing Skyline Windows & Neon Spire Accents */}
          <g fill="#FDE68A" opacity="0.78">
            <rect x="50" y="40" width="3" height="3" />
            <rect x="58" y="48" width="3" height="3" />
            <rect x="63" y="56" width="3" height="3" />
            <rect x="140" y="28" width="4" height="2" fill="#38BDF8" />
            <rect x="137" y="46" width="10" height="2" fill="#38BDF8" />
            <rect x="135" y="64" width="14" height="2" fill="#F59E0B" />
            <rect x="186" y="48" width="3" height="3" />
            <rect x="195" y="56" width="3" height="3" />
            <rect x="272" y="46" width="4" height="3" />
            <rect x="282" y="54" width="4" height="3" />
          </g>
          <path d="M0 88 Q160 76 320 88 L320 112 L0 112 Z" fill="#2D3748" />
        </>
      ) : biomeId === 'kurdistan' ? (
        <>
          <path
            d="M0 84 L44 28 L92 68 L152 18 L216 66 L272 30 L320 74 L320 112 L0 112 Z"
            fill={b.farMountain}
          />
          <path d="M44 28 L56 43 L44 39 L33 44 Z" fill="#F8FAFC" opacity="0.92" />
          <path d="M152 18 L168 37 L152 32 L138 38 Z" fill="#FFFFFF" opacity="0.96" />
          <path d="M272 30 L285 45 L272 41 L260 46 Z" fill="#F8FAFC" opacity="0.9" />
          <path d="M0 90 Q80 58 160 76 T320 76 L320 112 L0 112 Z" fill={b.nearRidge} />
          {/* Stone Viaduct Arches */}
          <g fill="#78716C" stroke="#44403C" strokeWidth="1.2">
            <rect x="82" y="72" width="156" height="18" />
            <path d="M96 90 A12 12 0 0 1 120 90 Z" fill={b.midMountain} />
            <path d="M132 90 A12 12 0 0 1 156 90 Z" fill={b.midMountain} />
            <path d="M168 90 A12 12 0 0 1 192 90 Z" fill={b.midMountain} />
            <path d="M204 90 A12 12 0 0 1 228 90 Z" fill={b.midMountain} />
          </g>
        </>
      ) : (
        <>
          <path
            d="M0 84 L48 36 L96 72 L156 26 L218 72 L268 40 L320 76 L320 112 L0 112 Z"
            fill={b.farMountain}
          />
          {biomeId !== 'desert' && (
            <>
              <path d="M48 36 L59 48 L48 45 L38 49 Z" fill="#F8FAFC" opacity="0.88" />
              <path d="M156 26 L170 42 L156 38 L144 43 Z" fill="#F8FAFC" opacity="0.94" />
              <path d="M268 40 L279 51 L268 48 L258 51 Z" fill="#F8FAFC" opacity="0.86" />
            </>
          )}

          <path d="M0 90 Q75 60 155 80 T320 78 L320 112 L0 112 Z" fill={b.nearRidge} />

          {/* Highlands pine clusters & wooden trestle */}
          {biomeId === 'highlands' && (
            <>
              <g fill="#1E3F32">
                <polygon points="40,86 48,62 56,86" />
                <polygon points="56,88 63,68 70,88" />
                <polygon points="244,86 253,58 262,86" />
                <polygon points="262,88 270,66 278,88" />
              </g>
              <g stroke="#78350F" strokeWidth="2.4">
                <line x1="126" y1="84" x2="194" y2="84" />
                <line x1="138" y1="84" x2="138" y2="96" />
                <line x1="160" y1="84" x2="160" y2="96" />
                <line x1="182" y1="84" x2="182" y2="96" />
              </g>
            </>
          )}

          {biomeId === 'desert' && (
            <g stroke="#2E6B3E" strokeWidth="4" strokeLinecap="round" fill="none">
              <path d="M62 88 V64 M62 76 H55 V70 M62 73 H69 V68" />
              <path d="M214 90 V68 M214 78 H208 V73" />
            </g>
          )}

          {biomeId === 'forest' && (
            <>
              <g fill="#0F201F">
                <polygon points="26,92 36,56 46,92" />
                <polygon points="74,90 83,62 92,90" />
                <polygon points="222,92 232,58 242,92" />
              </g>
              <g stroke="#BAE6FD" strokeWidth="1.3" opacity="0.5">
                <line x1="40" y1="8" x2="32" y2="28" />
                <line x1="110" y1="12" x2="102" y2="32" />
                <line x1="190" y1="6" x2="182" y2="26" />
                <line x1="280" y1="16" x2="272" y2="36" />
              </g>
            </>
          )}

          {biomeId === 'snow' && (
            <g fill="#FFFFFF" opacity="0.88">
              <circle cx="54" cy="18" r="2.2" />
              <circle cx="122" cy="24" r="1.8" />
              <circle cx="195" cy="14" r="2.4" />
              <circle cx="282" cy="28" r="1.8" />
              <circle cx="90" cy="50" r="1.6" />
              <circle cx="230" cy="46" r="2" />
            </g>
          )}
        </>
      )}

      {/* Custom landmark overlays for Cairo, Volcano, and Tokyo */}
      {biomeId === 'cairo' && (
        <g>
          {/* Three Pyramids of Giza */}
          <polygon points="36,92 86,44 102,92" fill="#6D361B" />
          <polygon points="86,44 102,92 142,92" fill="#D98A3A" />
          <polygon points="108,92 178,24 198,92" fill="#7D3E1F" />
          <polygon points="178,24 198,92 252,92" fill="#F2B862" />
          <polygon points="222,92 268,48 282,92" fill="#683219" />
          <polygon points="268,48 282,92 314,92" fill="#D88334" />
          {/* Golden Sphinx & Obelisk silhouette */}
          <path d="M126 92 L130 82 L144 80 L151 71 L159 71 L162 81 L172 86 L174 92 Z" fill="#4A2214" />
          <polygon points="44,92 47,56 50,50 53,56 56,92" fill="#C78846" />
          <polygon points="47,56 50,50 53,56" fill="#FDE047" />
        </g>
      )}

      {biomeId === 'volcano' && (
        <g>
          {/* Erupting volcanic caldera cones */}
          <circle cx="176" cy="30" r="32" fill="rgba(249, 115, 22, 0.32)" />
          <path d="M18 96 L78 44 L92 48 L106 44 L158 96 Z" fill="#2A1115" />
          <path d="M98 96 L160 28 L176 34 L192 28 L272 96 Z" fill="#1F0D11" />
          <path d="M172 34 Q158 60 144 92" fill="none" stroke="#F97316" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M180 34 Q198 58 214 92" fill="none" stroke="#FDBA74" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="164" cy="18" r="2.2" fill="#FEF08A" />
          <circle cx="190" cy="15" r="2" fill="#FB923C" />
          <circle cx="144" cy="24" r="1.8" fill="#FB923C" />
          <circle cx="212" cy="26" r="2" fill="#FEF08A" />
        </g>
      )}

      {biomeId === 'tokyo' && (
        <g>
          {/* Mount Fuji with moonlit snow cap */}
          <path d="M74 92 Q132 58 152 34 L174 34 Q194 58 252 92 Z" fill="#1B1D47" />
          <path d="M152 34 L174 34 L192 54 L178 49 L163 56 L148 49 L134 54 Z" fill="#F4EEFF" opacity="0.88" />
          {/* Neon Skyscrapers */}
          <rect x="20" y="42" width="24" height="52" fill="#0F152D" />
          <rect x="22" y="40" width="20" height="2.5" fill="#F43F5E" />
          <rect x="50" y="32" width="26" height="62" fill="#121A38" />
          <rect x="52" y="30" width="22" height="2.5" fill="#38BDF8" />
          <rect x="246" y="36" width="28" height="58" fill="#111834" />
          <rect x="248" y="34" width="24" height="2.5" fill="#EC4899" />
          <rect x="280" y="48" width="24" height="46" fill="#0F152D" />
          <rect x="282" y="46" width="20" height="2.5" fill="#38BDF8" />
          {/* Red Tokyo Tower */}
          <path d="M210 92 L222 22 L234 92" fill="none" stroke="#EF4444" strokeWidth="2.8" />
          <rect x="215" y="54" width="14" height="4" fill="#F8FAFC" />
          <rect x="218" y="38" width="8" height="3" fill="#F8FAFC" />
          <circle cx="222" cy="18" r="3" fill="#FB7185" />
          {/* Neon Rain */}
          <g stroke="#7DD3FC" strokeWidth="1" opacity="0.45">
            <line x1="94" y1="12" x2="88" y2="28" />
            <line x1="184" y1="16" x2="178" y2="32" />
            <line x1="270" y1="14" x2="264" y2="30" />
          </g>
        </g>
      )}

      {/* Foreground road & grass edge */}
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

  return (
    <StudioModalBackdrop
      ariaLabel="اختيار المرحلة والعالم"
      testId="stage-select-modal"
      accent="amber"
    >
      <div className="carbon-panel racing-modal-enter relative flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/28">
        {/* Top metallic gold accent bevel */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-sky-400"
          aria-hidden="true"
        />
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0A1019]/85 px-3.5 py-2 sm:gap-3 sm:px-5 sm:py-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="anime-skew rounded-lg border border-amber-400/55 bg-amber-500/18 px-2.5 py-0.5 font-display text-base font-black text-white sm:text-xl lg:text-2xl">
                <span className="anime-unskew block">المراحل والمدن ({BIOME_ORDER.length})</span>
              </h2>
              <span className="flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-xs font-black text-amber-300 sm:px-2.5 sm:py-1">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M12 2.5l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.35l-5.8 3.05 1.1-6.47-4.7-4.58 6.5-.95L12 2.5z" />
                </svg>
                <span className="font-mono-num" dir="ltr">
                  {totalStars}/{maxStars}
                </span>
              </span>
              <span className="flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-xs font-black text-cyan-200 sm:px-2.5 sm:py-1">
                <span className="font-mono-num" dir="ltr">
                  {save.gems}
                </span>
                <span>جوهرة</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400 [@media(max-height:460px)]:hidden">
              اعبر خط النهاية لفتح العالم التالي مجاناً، أو افتح أي خريطة فوراً بالجواهر النادرة
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المراحل"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 transition-all hover:border-amber-400/50 hover:text-white active:scale-95 sm:h-9 sm:w-9"
          >
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Interactive Filter Tabs */}
        <div
          className="flex shrink-0 items-center gap-2 border-b border-white/8 bg-[#0C1320]/85 px-3.5 py-2 sm:px-5"
          role="tablist"
          aria-label="تصفية الخرائط"
        >
          {(
            [
              { id: 'all', label: `كل الخرائط (${BIOME_ORDER.length})` },
              { id: 'new', label: `خرائط جديدة (${newWorldCount})` },
              { id: 'unlocked', label: `المفتوحة (${save.unlockedBiomes.length})` },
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
                className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all sm:text-sm ${
                  active
                    ? 'border border-amber-400/70 bg-amber-500/20 text-amber-200 shadow-sm'
                    : 'border border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 10 Stage Cards Grid */}
        <div className="modal-scroll flex-1 overflow-y-auto p-3.5 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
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
                  style={{ animationDelay: `${Math.min(idx * 40, 240)}ms` }}
                  className={`carbon-subcard card-stagger relative flex flex-col overflow-hidden rounded-2xl border transition-all ${
                    selected
                      ? 'border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.25)]'
                      : unlocked
                        ? 'border-white/12 hover:border-sky-400/50'
                        : 'border-white/10 opacity-95'
                  }`}
                >
                  {/* Colored biome accent top ribbon */}
                  <div
                    className="h-[3px] w-full shrink-0"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${b.accentHex}, transparent)`,
                    }}
                    aria-hidden="true"
                  />
                  {/* Custom Illustrated World Header */}
                  <div className="relative">
                    <WorldPreviewArt biomeId={id} locked={!unlocked} />

                    {/* Top Overlay Badges: Stage # + New tag + Star Rating */}
                    <div className="absolute inset-x-3 top-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-lg border border-white/15 bg-[#080D15]/88 px-2.5 py-1 text-xs font-black text-white">
                          المرحلة {b.stageNumber}
                        </span>
                        {b.isNew && (
                          <span className="rounded-md bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white shadow">
                            جديد
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <StarRating stars={stars} />
                        <span className="font-mono-num rounded-lg border border-white/15 bg-[#080D15]/88 px-2 py-1 text-xs font-bold text-amber-300">
                          {b.stageLengthMeters}m
                        </span>
                      </div>
                    </div>

                    {/* Bottom Status Ribbon + Surface Grip Chip */}
                    <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2">
                      {completed ? (
                        <span className="rounded-md bg-emerald-500/95 px-2 py-0.5 text-[11px] font-black text-slate-950 shadow">
                          مكتملة ✓
                        </span>
                      ) : selected ? (
                        <span className="rounded-md bg-amber-400/95 px-2 py-0.5 text-[11px] font-black text-slate-950 shadow">
                          محددة للسباق
                        </span>
                      ) : !unlocked ? (
                        <span className="rounded-md border border-white/15 bg-slate-950/90 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                          مغلقة
                        </span>
                      ) : (
                        <span />
                      )}
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold shadow ${gripBadge.className}`}
                      >
                        {gripBadge.label}
                      </span>
                    </div>

                    {/* Lock center badge when locked */}
                    {!unlocked && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#070B11]/45">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-[#0B1119]/92 text-slate-200 shadow-xl">
                          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                            <rect x="5" y="11" width="14" height="10" rx="2" />
                            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                          </svg>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-black text-white">{b.name}</h3>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                            +{b.completionBonus} عملة
                          </span>
                          <span className="font-mono-num rounded-md bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-300">
                            +{b.completionGems} جوهرة
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{b.subtitle}</p>

                      {/* Stage Progress Bar */}
                      <div className="mt-3">
                        <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-400">
                          <span>أفضل مسافة</span>
                          <span className="font-mono-num text-slate-200" dir="ltr">
                            {best}m / {b.stageLengthMeters}m
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                          <div
                            className="h-full rounded-full transition-[width]"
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
                        onClick={() => onSelectBiome(id)}
                        className={`min-h-[42px] w-full rounded-xl px-4 py-2 text-sm font-extrabold transition-all active:scale-95 ${
                          selected
                            ? 'border border-amber-400/70 bg-amber-500/20 text-amber-200'
                            : 'border border-white/12 bg-white/10 text-white hover:border-sky-400/50 hover:bg-white/16'
                        }`}
                      >
                        {selected ? 'المرحلة المحددة حالياً ✓' : `اختيار ${b.name}`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`unlock-stage-gems-btn-${id}`}
                        disabled={!canUnlockWithGems}
                        onClick={() => onUnlockBiomeWithGems(id)}
                        className={`min-h-[42px] w-full rounded-xl px-4 py-2 text-sm font-extrabold transition-all active:scale-95 ${
                          canUnlockWithGems
                            ? 'border border-cyan-400/65 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                            : 'cursor-not-allowed border border-white/10 bg-slate-800/75 text-slate-400'
                        }`}
                      >
                        {canUnlockWithGems
                          ? `فتح مبكر بـ ${gemCost} جوهرة`
                          : `فتح بـ ${gemCost} جوهرة أو أكمل المرحلة السابقة`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#090F17] px-3.5 py-2 sm:px-5 sm:py-3">
          <div className="text-xs font-semibold text-slate-300 sm:text-sm">
            المرحلة المختارة:{' '}
            <span className="font-extrabold text-amber-300">{BIOMES[save.selectedBiome].name}</span>
          </div>
          <button
            type="button"
            data-testid="start-selected-stage-btn"
            onClick={onStartSelected}
            className="btn-racing-primary inline-flex min-h-[36px] items-center justify-center gap-2 rounded-xl px-5 py-1.5 font-display text-sm font-black text-slate-950 transition-all active:scale-95 sm:min-h-[42px] sm:px-7 sm:text-base"
          >
            ابدأ السباق الآن
          </button>
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
