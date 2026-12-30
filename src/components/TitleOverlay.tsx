import React from 'react';
import {
  BIOME_ORDER,
  BIOMES,
  canClaimDailyReward,
  computePlayerLevel,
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
  onOpenRewards: (tab: 'daily' | 'achievements') => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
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
  const claimableMilestones = MILESTONES.filter(
    (m) => !save.claimedMilestones.includes(m.id) && isMilestoneUnlocked(save, m)
  ).length;

  const playSubtitle =
    save.selectedMode === 'stages'
      ? `${activeBiome.name} · الهدف ${activeBiome.stageLengthMeters}m`
      : save.selectedMode === 'endless'
        ? `${activeBiome.name} · لا نهائي (الأفضل ${save.bestEndlessDistance}m)`
        : `${activeBiome.name} · سباق البوابات (الأفضل ${save.bestTimeAttackDistance}m)`;

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-6 lg:p-8"
    >
      {/* Top Bar: Player Level + Coins + Gems (right in RTL) & Quick Action Icons (left in RTL) */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {/* Player Level & Profile Badge */}
          <button
            type="button"
            data-testid="open-profile-btn"
            onClick={() => onOpenRewards('achievements')}
            title="الملف الشخصي والإنجازات"
            className="carbon-hud group relative flex min-h-[44px] items-center gap-2.5 rounded-xl border border-sky-400/35 px-2.5 py-1.5 text-right transition-all hover:border-sky-300/75 active:scale-95 sm:px-3"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 font-mono-num text-sm font-black text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.45)]">
              {playerLevel.level}
            </div>
            <div className="hidden flex-col sm:flex">
              <div className="flex items-center gap-1.5 text-[11px] font-black leading-none text-white">
                <span>المستوى {playerLevel.level}</span>
                <span className="text-sky-300">· {playerLevel.rankTitle}</span>
              </div>
              <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-sky-300 to-blue-500"
                  style={{ width: `${Math.max(8, playerLevel.progressPct)}%` }}
                />
              </div>
            </div>
            <span className="text-xs font-extrabold text-sky-200 sm:hidden">
              م.{playerLevel.level}
            </span>
          </button>

          {/* Coin Balance */}
          <div className="carbon-hud flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/35 px-3 py-1.5 sm:px-3.5">
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="10" fill="#B45309" stroke="#18181B" strokeWidth="1.4" />
              <circle cx="12" cy="12" r="7.5" fill="#FACC15" />
              <circle cx="9.2" cy="9.2" r="2.2" fill="#FEF9C3" opacity="0.88" />
            </svg>
            <div className="flex flex-col leading-none">
              <span className="hidden text-[9px] font-bold text-amber-200/75 sm:block">عملات</span>
              <span
                className="font-mono-num text-sm font-extrabold text-amber-300 sm:text-base"
                data-testid="title-coins"
              >
                {save.coins.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Rare Gems Balance + Quick Shop (+) Button */}
          <div className="carbon-hud flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan-400/35 py-1.5 pl-1.5 pr-3 sm:pl-2 sm:pr-3.5">
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
              <polygon points="12,2 21,9.5 12,22 3,9.5" fill="#06B6D4" stroke="#083344" strokeWidth="1.4" />
              <polygon points="12,2 17,9.5 12,22 7,9.5" fill="#67E8F9" opacity="0.88" />
              <polygon points="12,4 15,9.5 12,12 9,9.5" fill="#ECFEFF" opacity="0.92" />
            </svg>
            <div className="flex flex-col leading-none">
              <span className="hidden text-[9px] font-bold text-cyan-200/75 sm:block">جواهر</span>
              <span
                className="font-mono-num text-sm font-extrabold text-cyan-300 sm:text-base"
                data-testid="title-gems"
              >
                {save.gems.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              data-testid="title-gems-plus-btn"
              onClick={() => onOpenShop('gems')}
              aria-label="شراء جواهر من المتجر"
              title="شراء جواهر"
              className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-sky-500 text-base font-black leading-none text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.45)] transition-all hover:brightness-110 active:scale-95"
            >
              +
            </button>
          </div>

          {/* Optional Free Gem Rewarded Ad Button with Cooldown */}
          <button
            type="button"
            data-testid="free-gem-ad-btn"
            disabled={adBusy || freeGemCooldownMs > 0}
            onClick={onWatchFreeGemAd}
            title="شاهد إعلاناً للحصول على جوهرة مجانية"
            className={`carbon-hud flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black transition-all active:scale-95 sm:px-3.5 ${
              freeGemCooldownMs > 0
                ? 'cursor-not-allowed border-white/15 text-slate-400 opacity-85'
                : 'border-emerald-400/70 text-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.35)] hover:border-emerald-300 hover:text-white'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-4 w-4 shrink-0 ${freeGemCooldownMs > 0 ? 'text-slate-400' : 'text-emerald-400'}`}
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
                'جوهرة مجانية'
              )}
            </span>
          </button>
        </div>

        {/* Quick Icon Utility Buttons: Install PWA, Shop, Daily Reward, Achievements, Settings, Audio */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <PWAInstallButton />

          {/* Shop Button */}
          <button
            type="button"
            data-testid="open-shop-btn"
            onClick={() => onOpenShop('gems')}
            aria-label="المتجر"
            title="المتجر"
            className="carbon-hud relative flex h-11 items-center gap-1.5 rounded-xl border border-amber-400/55 px-2.5 text-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.24)] transition-all hover:border-amber-300 hover:text-amber-200 active:scale-95 sm:px-3"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 7h12l1 13H5L6 7z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 7V6a3 3 0 0 1 6 0v1" />
            </svg>
            <span className="hidden text-xs font-extrabold text-white sm:inline">المتجر</span>
          </button>
          {/* Daily Reward Icon Button */}
          <button
            type="button"
            data-testid="open-rewards-btn"
            onClick={() => onOpenRewards('daily')}
            aria-label="المكافأة اليومية"
            title="المكافأة اليومية"
            className="carbon-hud relative flex h-11 items-center gap-1.5 rounded-xl border border-amber-400/35 px-2.5 text-amber-300 transition-all hover:border-amber-300 hover:text-amber-200 active:scale-95 sm:px-3"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              aria-hidden="true"
            >
              <rect x="3" y="8" width="18" height="4" rx="1" />
              <path d="M12 8v13" />
              <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
              <path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
            </svg>
            <span className="hidden text-xs font-extrabold text-white md:inline">المكافأة</span>
            {dailyReady && (
              <span className="absolute -left-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[10px] font-black text-slate-950 shadow">
                1
              </span>
            )}
          </button>

          {/* Achievements / Trophy Icon Button */}
          <button
            type="button"
            data-testid="open-achievements-btn"
            onClick={() => onOpenRewards('achievements')}
            aria-label="الإنجازات والملف"
            title="الإنجازات والملف"
            className="carbon-hud relative flex h-11 w-11 items-center justify-center rounded-xl border border-white/18 text-sky-300 transition-all hover:border-sky-400/75 hover:text-sky-200 active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
            </svg>
            {claimableMilestones > 0 && (
              <span className="absolute -left-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[10px] font-black text-slate-950 shadow">
                {claimableMilestones}
              </span>
            )}
          </button>

          {/* Settings Gear Button */}
          <button
            type="button"
            data-testid="open-settings-btn"
            onClick={onOpenSettings}
            aria-label="الإعدادات"
            title="الإعدادات"
            className="carbon-hud flex h-11 w-11 items-center justify-center rounded-xl border border-white/18 text-slate-100 transition-all hover:border-amber-400/70 hover:text-amber-300 active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
              />
            </svg>
          </button>

          {/* Audio Mute Button */}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={save.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            title={save.muted ? 'تشغيل الصوت [M]' : 'كتم الصوت [M]'}
            className="carbon-hud flex h-11 w-11 items-center justify-center rounded-xl border border-white/18 text-slate-100 transition-all hover:border-amber-400/70 hover:text-amber-300 active:scale-95"
          >
            {save.muted ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-red-400" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M23 9l-6 6M17 9l6 6" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Main Title Emblem, Studio Action Menu (Right in RTL) & Official Game Cover Showcase (Upper-Left in RTL on lg+) */}
      <div className="my-auto flex w-full items-start justify-between gap-6">
        <div className="flex max-w-md flex-col items-start gap-4">
          {/* Official Cover Emblem + Metallic Typography Lockup for "قمة السرعة" */}
          <div className="flex flex-col items-start">
            <div className="relative flex items-center gap-3.5">
              {/* Official Game Cover Miniature Crest with Gold Bevel & Animated Sheen */}
              <div className="cover-card-frame relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-300/85 bg-[#0A111B] sm:h-[74px] sm:w-[74px]">
                <img
                  src="./assets/aistudio/1798387405579_1d49508f.jpg"
                  alt="غلاف لعبة قمة السرعة"
                  className="h-full w-full object-cover object-center scale-110"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-amber-200/15"
                  aria-hidden="true"
                />
                {/* Animated light sheen sweep */}
                <div
                  className="logo-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-transparent via-white/75 to-transparent"
                  aria-hidden="true"
                />
              </div>

              <div className="flex flex-col">
                <div className="relative overflow-hidden">
                  <h1
                    className="font-display bg-gradient-to-b from-[#FFFBEB] via-[#FDE047] to-[#EA580C] bg-clip-text text-5xl font-black leading-[1.06] text-transparent sm:text-6xl"
                    style={{ filter: 'drop-shadow(0 5px 14px rgba(0, 0, 0, 0.88))' }}
                  >
                    قمة السرعة
                  </h1>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="h-[2.5px] w-9 rounded-full bg-gradient-to-l from-amber-400 via-orange-400 to-sky-400" aria-hidden="true" />
                  <span className="font-mono-num text-xs font-extrabold tracking-[0.28em] text-sky-100 hud-text-shadow sm:text-sm">
                    PEAK RACER
                  </span>
                  <span className="h-[2.5px] w-4 rounded-full bg-sky-400/80" aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* Active Stage & Vehicle Telemetry Chip */}
            <div className="carbon-hud mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/25 px-3.5 py-1.5 text-xs font-bold text-slate-200 sm:text-sm">
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full shadow-[0_0_8px_currentColor]"
                  style={{ backgroundColor: activeBiome.accentHex, color: activeBiome.accentHex }}
                  aria-hidden="true"
                />
                <span>{activeBiome.name}</span>
                {save.selectedMode === 'stages' && (
                  <span className="font-mono-num text-amber-300" dir="ltr">
                    ({activeBiome.stageLengthMeters}m)
                  </span>
                )}
              </span>
              <span className="text-slate-500" aria-hidden="true">
                •
              </span>
              <span className="text-sky-200">{activeVehicle.name}</span>
            </div>
          </div>

          {/* Game Modes + Primary Action Menu Stack */}
          <div className="pointer-events-auto flex w-full max-w-[396px] flex-col gap-2.5">
            {/* Game Modes Selector: المراحل / اللعب المفتوح / سباق الوقت */}
            <div
              className="carbon-hud grid grid-cols-3 gap-1 rounded-2xl border border-white/16 p-1.5"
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
                    className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-black transition-all active:scale-95 sm:text-[13px] ${
                      isActive
                        ? 'text-slate-950 shadow-[0_4px_14px_rgba(0,0,0,0.45)]'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`}
                    style={isActive ? { backgroundColor: mode.accent } : undefined}
                  >
                    {mode.name}
                  </button>
                );
              })}
            </div>

            <p className="px-1 text-xs font-semibold text-slate-100/95 hud-text-shadow">
              {activeMode.subtitle}
            </p>

            {/* Primary Play CTA — ابدأ السباق with Animated Light Sheen */}
            <button
              type="button"
              data-start="true"
              data-testid="play-btn"
              onClick={onPlay}
              className="btn-racing-primary group relative flex min-h-[64px] w-full items-center justify-between gap-3 overflow-hidden rounded-2xl border border-amber-200/80 px-5 py-3 text-slate-950 transition-all duration-150 active:scale-95"
            >
              <div
                className="logo-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                aria-hidden="true"
              />
              <div className="relative z-10 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/20 ring-1 ring-slate-950/15 shadow-inner">
                  <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
                    <path d="M7 5l13 7-13 7V5z" />
                  </svg>
                </span>
                <div className="text-right">
                  <div className="font-display text-2xl font-black leading-none">ابدأ السباق</div>
                  <div className="mt-1 text-[11px] font-bold text-slate-950/85">
                    {playSubtitle}
                  </div>
                </div>
              </div>
              <svg
                viewBox="0 0 24 24"
                className="relative z-10 h-6 w-6 shrink-0 transition-transform duration-150 group-hover:-translate-x-1"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 6l-6 6 6 6" />
              </svg>
            </button>

            {/* Secondary Action Row: Stages & Garage */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="open-stages-btn"
                onClick={onOpenStages}
                className="carbon-hud btn-racing-metal group relative flex min-h-[60px] items-center justify-start gap-2.5 overflow-hidden rounded-2xl border border-amber-400/35 px-3.5 py-2.5 text-white transition-all hover:border-amber-400/85 hover:bg-[#162232] active:scale-95"
              >
                <span className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-l from-amber-400/85 via-amber-200/45 to-transparent" aria-hidden="true" />
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/35 transition-transform group-hover:scale-105">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 21V4m0 0h11l-2 4 2 4H4" />
                  </svg>
                </span>
                <div className="text-right">
                  <div className="font-display text-base font-extrabold leading-none sm:text-lg">المراحل والمدن</div>
                  <div className="mt-1 text-[11px] font-bold text-emerald-300">
                    {save.unlockedBiomes.length}/{BIOME_ORDER.length} مفتوحة
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-testid="open-garage-btn"
                onClick={onOpenGarage}
                className="carbon-hud btn-racing-metal group relative flex min-h-[60px] items-center justify-start gap-2.5 overflow-hidden rounded-2xl border border-sky-400/35 px-3.5 py-2.5 text-white transition-all hover:border-sky-400/85 hover:bg-[#162232] active:scale-95"
              >
                <span className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-l from-sky-400/85 via-cyan-200/45 to-transparent" aria-hidden="true" />
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-400/35 transition-transform group-hover:scale-105">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                  </svg>
                </span>
                <div className="text-right">
                  <div className="font-display text-base font-extrabold leading-none sm:text-lg">الكراج</div>
                  <div className="mt-1 text-[11px] font-bold text-sky-300">
                    ترقيات ومركبات
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Official Game Cover Art Showcase Card (Floating cleanly in Upper-Left Sky on Desktop, never covering the live buggy) */}
        <div
          data-testid="game-cover-showcase"
          className="cover-float pointer-events-none hidden shrink-0 lg:block"
        >
          <div className="cover-card-frame relative w-[224px] overflow-hidden rounded-2xl bg-[#09101B] p-1.5 xl:w-[252px]">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-amber-300/30">
              <img
                src="./assets/aistudio/1798387405579_1d49508f.jpg"
                alt="الغلاف الرسمي للعبة قمة السرعة"
                className="h-full w-full object-cover object-center"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/15 to-amber-300/10"
                aria-hidden="true"
              />
              {/* Animated light sheen across cover art */}
              <div
                className="logo-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-amber-100/35 to-transparent"
                aria-hidden="true"
              />
              {/* Top corner edition tag */}
              <div className="absolute right-2 top-2 rounded-md border border-amber-300/50 bg-slate-950/80 px-2 py-0.5 text-[10px] font-black text-amber-300 shadow">
                الغلاف الرسمي
              </div>
              {/* Bottom cover title ribbon */}
              <div className="absolute inset-x-2.5 bottom-2 flex items-end justify-between gap-2">
                <div className="text-right">
                  <div className="font-display text-base font-black leading-none text-white drop-shadow">
                    قمة السرعة
                  </div>
                  <div className="mt-0.5 text-[10px] font-bold text-amber-200/90">
                    {BIOME_ORDER.length} عوالم · 2.5D &amp; قمرة القيادة
                  </div>
                </div>
                <span className="font-mono-num rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                  PRO
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Controls Hint & Stage Completion Counter */}
      <div className="flex flex-wrap items-end justify-between gap-2 text-xs font-bold text-slate-100/90 hud-text-shadow sm:text-sm">
        <span>D أو → للبنزين · A أو ← للفرامل · مسافة للنيترو · C للكاميرا</span>
        <span className="font-mono-num text-amber-200">
          المراحل المكتملة: {save.completedBiomes.length}/{BIOME_ORDER.length}
        </span>
      </div>
    </div>
  );
};
