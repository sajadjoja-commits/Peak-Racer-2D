import React from 'react';
import {
  BIOME_ORDER,
  BIOMES,
  canClaimDailyReward,
  computePlayerLevel,
  countClaimableDailyMissions,
  GAME_MODE_ORDER,
  GAME_MODES,
  isMilestoneUnlocked,
  MILESTONES,
  VEHICLES,
} from '../game/progression';
import { formatCooldownSeconds } from '../game/ads';
import type { GameMode, SaveData } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';
import type { ShopTab } from './ShopModal';

interface TitleOverlayProps {
  save: SaveData;
  freeGemCooldownMs: number;
  adBusy?: boolean;
  onWatchFreeGemAd: () => void;
  onOpenShop: (tab?: ShopTab) => void;
  onPlay: () => void;
  onSelectMode: (mode: GameMode) => void;
  onOpenStages: () => void;
  onOpenGarage: () => void;
  onOpenRewards: (tab: 'missions' | 'daily' | 'achievements') => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = React.memo(
  ({
    save,
    freeGemCooldownMs,
    adBusy = false,
    onWatchFreeGemAd,
    onOpenShop,
    onPlay,
    onSelectMode,
    onOpenStages,
    onOpenGarage,
    onOpenRewards,
    onOpenSettings,
    onToggleMute,
  }) => {
    const activeBiome = BIOMES[save.selectedBiome];
    const activeVehicle = VEHICLES[save.selectedVehicle];
    const activeMode = GAME_MODES[save.selectedMode];
    const playerLevel = computePlayerLevel(save);
    const dailyReady = canClaimDailyReward(save);
    const claimableMissions = countClaimableDailyMissions(save);
    const dailyAndMissionBadge = (dailyReady ? 1 : 0) + claimableMissions;
    const claimableMilestones = MILESTONES.filter(
      (m) => !save.claimedMilestones.includes(m.id) && isMilestoneUnlocked(save, m)
    ).length;

    const playSubtitle =
      save.selectedMode === 'stages'
        ? `${activeBiome.name} · ${activeBiome.stageLengthMeters}m`
        : save.selectedMode === 'endless'
          ? `${activeBiome.name} · الأفضل ${save.bestEndlessDistance}m`
          : `${activeBiome.name} · الأفضل ${save.bestTimeAttackDistance}m`;

    return (
      <div
        dir="rtl"
        className="landscape-compact-title modal-scroll safe-screen-pad pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto p-2.5 sm:p-4 lg:p-6"
      >
        {/* Top Bar: Sleek Translucent Player Telemetry (right in RTL) & Compact Utility Icons (left in RTL) */}
        <div className="flex flex-wrap items-center justify-between gap-1 sm:gap-1.5 [@media(max-height:520px)]:flex-nowrap">
          <div className="pointer-events-auto flex min-w-0 flex-wrap items-center gap-1 sm:gap-1.5 [@media(max-height:520px)]:flex-nowrap">
            {/* Player Level Pill */}
            <button
              type="button"
              data-testid="open-profile-btn"
              onClick={() => onOpenRewards('achievements')}
              title="الملف الشخصي والإنجازات"
              className="hud-glass group flex h-8 shrink-0 items-center gap-1 rounded-xl border border-sky-400/45 px-1.5 text-right transition-all hover:border-sky-300/75 active:scale-95 sm:h-9 sm:gap-1.5 sm:px-2.5 lg:h-10"
            >
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-sky-400 to-blue-600 font-mono-num text-[10px] font-black text-slate-950 sm:h-6 sm:w-6 sm:text-xs">
                {playerLevel.level}
              </div>
              <div className="hidden flex-col lg:flex">
                <div className="flex items-center gap-1 text-[10px] font-black leading-none text-white">
                  <span>المستوى {playerLevel.level}</span>
                  <span className="text-sky-300">· {playerLevel.rankTitle}</span>
                </div>
                <div className="mt-1 h-1 w-20 overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-sky-300 to-blue-500"
                    style={{ width: `${Math.max(8, playerLevel.progressPct)}%` }}
                  />
                </div>
              </div>
              <span className="text-[10px] font-extrabold text-sky-200 lg:hidden">
                م.{playerLevel.level}
              </span>
            </button>

            {/* Coins & Gems Unified Compact Pill */}
            <div className="hud-glass flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/18 px-2 sm:h-9 sm:gap-2.5 sm:px-2.5 lg:h-10 lg:px-3">
              <div className="flex items-center gap-1">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" fill="#B45309" stroke="#18181B" strokeWidth="1.4" />
                  <circle cx="12" cy="12" r="7.5" fill="#FACC15" />
                </svg>
                <span
                  className="font-mono-num text-[11px] font-extrabold text-amber-300 sm:text-sm"
                  data-testid="title-coins"
                >
                  {save.coins.toLocaleString()}
                </span>
              </div>

              <span className="h-4 w-px bg-white/15" aria-hidden="true" />

              <div className="flex items-center gap-1">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true">
                  <polygon points="12,2 21,9.5 12,22 3,9.5" fill="#06B6D4" stroke="#083344" strokeWidth="1.4" />
                  <polygon points="12,2 17,9.5 12,22 7,9.5" fill="#67E8F9" opacity="0.88" />
                </svg>
                <span
                  className="font-mono-num text-[11px] font-extrabold text-cyan-300 sm:text-sm"
                  data-testid="title-gems"
                >
                  {save.gems.toLocaleString()}
                </span>
                <button
                  type="button"
                  data-testid="title-gems-plus-btn"
                  onClick={() => onOpenShop('gems')}
                  aria-label="شراء جواهر من المتجر"
                  title="شراء جواهر"
                  className="mr-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-cyan-400 to-sky-500 text-xs font-black leading-none text-slate-950 transition-all hover:brightness-110 active:scale-95 sm:h-5.5 sm:w-5.5"
                >
                  +
                </button>
              </div>
            </div>

            {/* Free Gem Ad Pill */}
            <button
              type="button"
              data-testid="free-gem-ad-btn"
              disabled={adBusy || freeGemCooldownMs > 0}
              onClick={onWatchFreeGemAd}
              title="شاهد إعلاناً للحصول على جوهرة مجانية"
              className={`hud-glass flex h-8 shrink-0 items-center gap-1 rounded-xl border px-1.5 text-[10px] font-black transition-all active:scale-95 sm:h-9 sm:px-2.5 sm:text-[11px] lg:h-10 ${
                freeGemCooldownMs > 0
                  ? 'cursor-not-allowed border-white/12 text-slate-400 opacity-80'
                  : 'border-emerald-400/65 text-emerald-300 hover:border-emerald-300 hover:text-white'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className={`h-3.5 w-3.5 shrink-0 ${freeGemCooldownMs > 0 ? 'text-slate-400' : 'text-emerald-400'}`}
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11.1-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z" />
              </svg>
              <span className="whitespace-nowrap">
                {freeGemCooldownMs > 0 ? (
                  <span className="font-mono-num" dir="ltr">
                    {formatCooldownSeconds(freeGemCooldownMs)}
                  </span>
                ) : (
                  <>
                    <span className="hidden md:inline">جوهرة مجانية</span>
                    <span className="md:hidden">+1 جوهرة</span>
                  </>
                )}
              </span>
            </button>
          </div>

          {/* Right/Left Utility Icons */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            <PWAInstallButton />

            <button
              type="button"
              data-testid="open-shop-btn"
              onClick={() => onOpenShop('gems')}
              aria-label="المتجر"
              title="المتجر"
              className="hud-glass relative flex h-8 items-center gap-1 rounded-xl border border-amber-400/50 px-2 text-amber-300 transition-all hover:border-amber-300 active:scale-95 sm:h-9 sm:px-2.5 lg:h-10"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 7h12l1 13H5L6 7z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 7V6a3 3 0 0 1 6 0v1" />
              </svg>
              <span className="hidden text-[11px] font-extrabold text-white md:inline">المتجر</span>
            </button>

            <button
              type="button"
              data-testid="open-rewards-btn"
              onClick={() => onOpenRewards(claimableMissions > 0 || !dailyReady ? 'missions' : 'daily')}
              aria-label="المهام والمكافآت"
              title="المهام اليومية والمكافآت"
              className="hud-glass relative flex h-8 items-center gap-1 rounded-xl border border-amber-400/35 px-2 text-amber-300 transition-all hover:border-amber-300 active:scale-95 sm:h-9 sm:px-2.5 lg:h-10"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <rect x="3" y="8" width="18" height="4" rx="1" />
                <path d="M12 8v13" />
                <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
                <path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
              </svg>
              <span className="hidden text-[11px] font-extrabold text-white lg:inline">المهام</span>
              {dailyAndMissionBadge > 0 && (
                <span className="absolute -left-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[9px] font-black text-slate-950 shadow">
                  {dailyAndMissionBadge}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="open-achievements-btn"
              onClick={() => onOpenRewards('achievements')}
              aria-label="الإنجازات والملف"
              title="الإنجازات والملف"
              className="hud-glass relative flex h-8 w-8 items-center justify-center rounded-xl border border-white/16 text-sky-300 transition-all hover:border-sky-400/75 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
              </svg>
              {claimableMilestones > 0 && (
                <span className="absolute -left-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[9px] font-black text-slate-950 shadow">
                  {claimableMilestones}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="open-settings-btn"
              onClick={onOpenSettings}
              aria-label="الإعدادات"
              title="الإعدادات"
              className="hud-glass flex h-8 w-8 items-center justify-center rounded-xl border border-white/16 text-slate-100 transition-all hover:border-amber-400/70 hover:text-amber-300 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={save.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              title={save.muted ? 'تشغيل الصوت [M]' : 'كتم الصوت [M]'}
              className="hud-glass flex h-8 w-8 items-center justify-center rounded-xl border border-white/16 text-slate-100 transition-all hover:border-amber-400/70 hover:text-amber-300 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
            >
              {save.muted ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-red-400 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M23 9l-6 6M17 9l6 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Middle Section: Refined Compact Action Stack (Right in RTL) + Official Cover Card (Left in RTL) */}
        <div className="my-auto flex w-full items-center justify-between gap-4 py-1">
          <div className="flex w-full max-w-[300px] flex-col items-start gap-2 sm:max-w-[325px] lg:max-w-[385px] lg:gap-3">
            {/* Title Lockup */}
            <div className="flex flex-col items-start">
              <div className="relative flex items-center gap-2.5 lg:gap-3.5">
                <div className="cover-card-frame relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-amber-300/85 bg-[#0A111B] sm:h-12 sm:w-12 lg:h-16 lg:w-16 lg:rounded-2xl">
                  <img
                    src="./assets/cover-art.jpg"
                    alt="غلاف لعبة قمة السرعة"
                    className="h-full w-full scale-115 object-cover object-center"
                  />
                  <div
                    className="logo-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                    aria-hidden="true"
                  />
                </div>

                <div className="flex flex-col">
                  <h1
                    className="font-display bg-gradient-to-b from-[#FFFBEB] via-[#FDE047] to-[#EA580C] bg-clip-text text-3xl font-black leading-[1.05] text-transparent sm:text-4xl lg:text-5xl"
                    style={{ filter: 'drop-shadow(0 4px 12px rgba(0, 0, 0, 0.85))' }}
                  >
                    قمة السرعة
                  </h1>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="h-[2.5px] w-6 rounded-full bg-gradient-to-l from-amber-400 to-sky-400 sm:w-8" aria-hidden="true" />
                    <span className="anime-skew inline-flex rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-black text-sky-200 ring-1 ring-sky-300/40 sm:text-[10px]">
                      <span className="anime-unskew">تحدّي القمم الجبلية</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Compact Stage & Vehicle Chip */}
              <div className="hud-glass mt-1.5 flex items-center gap-1.5 rounded-full border border-white/18 px-2.5 py-0.5 text-[10px] font-bold text-slate-100 sm:mt-2 sm:text-[11px] lg:text-xs">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: activeBiome.accentHex }}
                  aria-hidden="true"
                />
                <span>{activeBiome.name}</span>
                {save.selectedMode === 'stages' && (
                  <span className="font-mono-num text-amber-300" dir="ltr">
                    ({activeBiome.stageLengthMeters}m)
                  </span>
                )}
                <span className="text-slate-400">•</span>
                <span className="text-sky-200">{activeVehicle.name}</span>
              </div>
            </div>

            {/* Action Menu Stack */}
            <div className="pointer-events-auto flex w-full flex-col gap-1.5 lg:gap-2.5">
              {/* Modes Segmented Switcher */}
              <div
                className="hud-glass grid grid-cols-3 gap-1 rounded-xl border border-white/18 p-1"
                role="radiogroup"
                aria-label="أوضاع اللعب"
              >
                {GAME_MODE_ORDER.map((modeId) => {
                  const mode = GAME_MODES[modeId];
                  const isActive = save.selectedMode === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      data-testid={`mode-btn-${modeId}`}
                      onClick={() => onSelectMode(modeId)}
                      className={`min-h-[30px] rounded-lg px-1.5 py-1 text-[11px] font-black transition-all active:scale-95 sm:min-h-[32px] lg:min-h-[38px] lg:text-xs ${
                        isActive
                          ? 'text-slate-950 shadow'
                          : 'text-slate-200 hover:bg-white/8 hover:text-white'
                      }`}
                      style={isActive ? { backgroundColor: mode.accent } : undefined}
                    >
                      {mode.name}
                    </button>
                  );
                })}
              </div>

              <p className="landscape-hide px-1 text-xs font-semibold text-slate-100/90 hud-text-shadow">
                {activeMode.subtitle}
              </p>

              {/* Primary Play CTA */}
              <button
                type="button"
                data-start="true"
                data-testid="play-btn"
                onClick={onPlay}
                className="btn-racing-primary group relative flex min-h-[44px] w-full items-center justify-between gap-2.5 overflow-hidden rounded-xl border-2 border-amber-200/90 px-3.5 py-2 text-slate-950 transition-all duration-150 active:scale-95 sm:min-h-[48px] lg:min-h-[58px] lg:rounded-2xl lg:px-5"
              >
                <div
                  className="logo-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950/20 lg:h-10 lg:w-10 lg:rounded-xl">
                    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current lg:h-5 lg:w-5" aria-hidden="true">
                      <path d="M7 5l13 7-13 7V5z" />
                    </svg>
                  </span>
                  <div className="text-right">
                    <div className="font-display text-base font-black leading-none sm:text-lg lg:text-2xl">
                      ابدأ السباق
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold text-slate-950/80 lg:text-[11px]">
                      {playSubtitle}
                    </div>
                  </div>
                </div>
                <svg
                  viewBox="0 0 24 24"
                  className="relative z-10 h-5 w-5 shrink-0 transition-transform duration-150 group-hover:-translate-x-1"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 6l-6 6 6 6" />
                </svg>
              </button>

              {/* Secondary Row: Stages & Garage */}
              <div className="grid grid-cols-2 gap-1.5 lg:gap-2.5">
                <button
                  type="button"
                  data-testid="open-stages-btn"
                  onClick={onOpenStages}
                  className="hud-glass group relative flex min-h-[42px] items-center justify-start gap-2 overflow-hidden rounded-xl border border-amber-400/45 px-2.5 py-1.5 text-white transition-all hover:border-amber-400/85 active:scale-95 sm:min-h-[46px] lg:min-h-[54px] lg:px-3.5"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/18 text-amber-400 ring-1 ring-amber-400/35 lg:h-8 lg:w-8">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 21V4m0 0h11l-2 4 2 4H4" />
                    </svg>
                  </span>
                  <div className="text-right">
                    <div className="font-display text-xs font-extrabold leading-none sm:text-sm lg:text-base">
                      المراحل والمدن
                    </div>
                    <div className="mt-0.5 text-[9px] font-bold text-emerald-300 sm:text-[10px]">
                      {save.unlockedBiomes.length}/{BIOME_ORDER.length} مفتوحة
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="open-garage-btn"
                  onClick={onOpenGarage}
                  className="hud-glass group relative flex min-h-[42px] items-center justify-start gap-2 overflow-hidden rounded-xl border border-sky-400/45 px-2.5 py-1.5 text-white transition-all hover:border-sky-400/85 active:scale-95 sm:min-h-[46px] lg:min-h-[54px] lg:px-3.5"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/18 text-sky-400 ring-1 ring-sky-400/35 lg:h-8 lg:w-8">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                    </svg>
                  </span>
                  <div className="text-right">
                    <div className="font-display text-xs font-extrabold leading-none sm:text-sm lg:text-base">
                      الكراج
                    </div>
                    <div className="mt-0.5 text-[9px] font-bold text-sky-300 sm:text-[10px]">
                      ترقيات ومركبات
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Official Game Cover Art Showcase Card (Sleek & proportionate, visible on landscape mobile & desktop) */}
          <div
            data-testid="game-cover-showcase"
            className="cover-float pointer-events-none hidden shrink-0 self-start sm:block"
          >
            <div className="cover-card-frame relative w-[138px] overflow-hidden rounded-2xl bg-[#09101B]/90 p-1 md:w-[168px] lg:w-[216px] lg:p-1.5">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-amber-300/35">
                <img
                  src="./assets/cover-art.jpg"
                  alt="الغلاف الرسمي للعبة قمة السرعة"
                  className="h-full w-full scale-115 object-cover object-center"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/15 to-amber-300/10"
                  aria-hidden="true"
                />
                <div
                  className="logo-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-transparent via-amber-100/35 to-transparent"
                  aria-hidden="true"
                />
                <div className="anime-skew absolute right-1.5 top-1.5 rounded-md border border-amber-300/60 bg-slate-950/85 px-1.5 py-0.5 text-[8px] font-black text-amber-300 shadow md:text-[10px]">
                  <span className="anime-unskew block">الغلاف الرسمي</span>
                </div>
                <div className="absolute inset-x-2 bottom-1.5 flex items-end justify-between gap-1">
                  <div className="text-right">
                    <div className="font-display text-[11px] font-black leading-none text-white drop-shadow md:text-sm lg:text-base">
                      قمة السرعة
                    </div>
                    <div className="mt-0.5 text-[8px] font-bold text-amber-200/90 md:text-[9px]">
                      {BIOME_ORDER.length} عوالم · سباق
                    </div>
                  </div>
                  <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[8px] font-black text-amber-300 md:text-[9px]">
                    احترافي
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Quiet Footer */}
        <div className="flex items-end justify-between gap-2 text-[10px] font-bold text-slate-100/90 hud-text-shadow lg:text-xs">
          <span className="hidden lg:inline">
            D أو → للبنزين · A أو ← للفرامل · مسافة للنيترو · C للكاميرا
          </span>
          <span className="font-mono-num mr-auto text-amber-200 lg:mr-0">
            المراحل المكتملة: {save.completedBiomes.length}/{BIOME_ORDER.length}
          </span>
        </div>
      </div>
    );
  }
);

TitleOverlay.displayName = 'TitleOverlay';
