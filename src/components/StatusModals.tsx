import React from 'react';
import { BIOMES, GAME_MODES, getNextBiome, VEHICLES } from '../game/progression';
import type { BiomeId, CameraViewMode, RunSummary } from '../game/types';
import { StudioModalBackdrop } from './StudioModalBackdrop';

interface PauseModalProps {
  cameraMode: CameraViewMode;
  onToggleCameraMode: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  cameraMode,
  onToggleCameraMode,
  onResume,
  onRestart,
  onOpenGarage,
  onOpenSettings,
  onMainMenu,
}) => {
  return (
    <StudioModalBackdrop
      ariaLabel="إيقاف مؤقت"
      testId="pause-modal"
      zIndexClass="z-30"
      accent="amber"
    >
      <div className="carbon-panel racing-modal-enter modal-scroll relative max-h-[94dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-amber-400/35 p-3.5 sm:p-5">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-sky-400"
          aria-hidden="true"
        />
        <div className="flex items-center gap-3">
          <div className="anime-skew flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-400/45 bg-amber-500/18 text-amber-300 sm:h-10 sm:w-10">
            <svg viewBox="0 0 24 24" className="anime-unskew h-4.5 w-4.5 fill-current sm:h-5 sm:w-5" aria-hidden="true">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </div>
          <div>
            <h2 className="font-display text-xl font-black leading-none text-white sm:text-2xl">إيقاف مؤقت</h2>
            <p className="mt-1 text-xs text-slate-400">
              استعد لمواصلة تسلق المرتفعات
            </p>
          </div>
        </div>

        <div className="mt-3.5 flex flex-col gap-2 sm:mt-5 sm:gap-2.5">
          <button
            type="button"
            data-testid="pause-resume-btn"
            onClick={onResume}
            className="btn-racing-primary min-h-[42px] w-full rounded-xl px-5 py-2 font-display text-lg font-black text-slate-950 transition-all active:scale-95 sm:min-h-[46px] sm:text-xl"
          >
            استمرار
          </button>

          <button
            type="button"
            data-testid="pause-camera-toggle-btn"
            onClick={onToggleCameraMode}
            className={`carbon-subcard flex min-h-[38px] w-full items-center justify-between rounded-xl border px-4 py-1.5 text-xs font-extrabold transition-all active:scale-95 sm:min-h-[42px] sm:text-sm ${
              cameraMode === 'cockpit'
                ? 'border-amber-400/65 bg-amber-500/16 text-amber-200'
                : 'border-sky-400/35 text-sky-100 hover:border-sky-400/70'
            }`}
          >
            <span>زاوية الكاميرا:</span>
            <span className="font-black">
              {cameraMode === 'cockpit' ? 'داخل السيارة (قمرة القيادة)' : 'منظور جانبي'}
            </span>
          </button>

          <button
            type="button"
            data-testid="pause-restart-btn"
            onClick={onRestart}
            className="carbon-subcard min-h-[38px] w-full rounded-xl border border-white/15 px-5 py-1.5 text-xs font-extrabold text-white transition-all hover:border-amber-400/50 hover:bg-[#1A2636] active:scale-95 sm:min-h-[42px] sm:text-sm"
          >
            إعادة المرحلة
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="pause-garage-btn"
              onClick={onOpenGarage}
              className="carbon-subcard min-h-[38px] rounded-xl border border-sky-400/25 px-4 py-1.5 text-xs font-extrabold text-sky-100 transition-all hover:border-sky-400/70 hover:bg-[#1A2636] active:scale-95 sm:min-h-[42px] sm:text-sm"
            >
              الكراج
            </button>

            <button
              type="button"
              data-testid="pause-settings-btn"
              onClick={onOpenSettings}
              className="carbon-subcard min-h-[38px] rounded-xl border border-white/15 px-4 py-1.5 text-xs font-extrabold text-slate-100 transition-all hover:border-amber-400/60 hover:bg-[#1A2636] active:scale-95 sm:min-h-[42px] sm:text-sm"
            >
              الإعدادات
            </button>
          </div>

          <button
            type="button"
            data-testid="pause-mainmenu-btn"
            onClick={onMainMenu}
            className="min-h-[36px] w-full rounded-xl border border-white/10 bg-white/5 px-5 py-1.5 text-xs font-bold text-slate-300 transition-all hover:bg-white/10 hover:text-white active:scale-95 sm:min-h-[40px] sm:text-sm"
          >
            الرئيسية
          </button>
        </div>
      </div>
    </StudioModalBackdrop>
  );
};

interface GameOverModalProps {
  summary: RunSummary;
  totalCoins: number;
  totalGems: number;
  unlockedBiomes: BiomeId[];
  coinsDoubled?: boolean;
  adBusy?: boolean;
  onRevive: () => void;
  onAdRevive: () => void;
  onAdDoubleCoins: () => void;
  onTryAgain: () => void;
  onNextStage: (nextBiomeId: BiomeId) => void;
  onOpenGarage: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  totalCoins,
  totalGems,
  unlockedBiomes,
  coinsDoubled = false,
  adBusy = false,
  onRevive,
  onAdRevive,
  onAdDoubleCoins,
  onTryAgain,
  onNextStage,
  onOpenGarage,
  onMainMenu,
}) => {
  const isVictory = summary.reason === 'victory';
  const nextBiome = getNextBiome(summary.biomeId);
  const canAdvanceToNext = isVictory && nextBiome !== null && unlockedBiomes.includes(nextBiome);
  const canAffordRevive = !isVictory && totalGems >= summary.reviveGemCost;
  const totalRunGemsEarned = summary.gemsEarned + summary.completionGems;
  const totalRunCoinsEarned = summary.coinsEarned + summary.completionBonus;

  const reasonBadge =
    summary.reason === 'time'
      ? 'انتهاء الوقت'
      : summary.reason === 'flipped'
        ? 'انقلاب المركبة'
        : 'نفاد الوقود';

  const headline = isVictory ? 'تم إنهاء المرحلة!' : 'انتهت المحاولة';

  const subtitle = isVictory
    ? 'أداء أسطوري! عبرت خط النهاية وحصدت النجوم الثلاث.'
    : summary.reason === 'time'
      ? 'نفدت الثواني قبل بلوغ بوابة التوقيت — استخدم جوهرة للإكمال فوراً.'
      : summary.reason === 'flipped'
        ? 'انقلبت المركبة على المنحدر — يمكنك إكمال السباق من مكانك باستخدام جوهرة.'
        : 'فرغ الخزان قبل المحطة التالية — أكمل السباق بخزان ممتلئ أو طوّر سعة الوقود.';

  return (
    <StudioModalBackdrop
      ariaLabel={isVictory ? 'تم إنهاء المرحلة' : 'انتهت المحاولة'}
      testId={isVictory ? 'victory-modal' : 'gameover-modal'}
      zIndexClass="z-30"
      accent={isVictory ? 'emerald' : 'amber'}
    >
      <div
        className={`carbon-panel racing-modal-enter modal-scroll relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border p-4 sm:p-6 ${
          isVictory
            ? 'border-amber-400/55 shadow-[0_0_52px_rgba(245,158,11,0.28)]'
            : 'border-white/20'
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] ${
            isVictory
              ? 'bg-gradient-to-l from-amber-300 via-yellow-200 to-emerald-400'
              : 'bg-gradient-to-l from-red-500 via-amber-400 to-sky-400'
          }`}
          aria-hidden="true"
        />
        {/* Victory 3 Animated Golden Stars Celebration Header */}
        {isVictory && (
          <div
            className="mb-3 flex items-end justify-center gap-3 pt-1"
            aria-label="3 نجوم ذهبية"
          >
            <svg
              viewBox="0 0 24 24"
              className="star-pop-1 h-10 w-10 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.75)]"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2.2l2.95 6 6.6.96-4.78 4.66 1.13 6.58L12 17.3l-5.9 3.1 1.13-6.58L2.45 9.16l6.6-.96L12 2.2z" />
            </svg>
            <svg
              viewBox="0 0 24 24"
              className="star-pop-2 -translate-y-2 h-13 w-13 text-yellow-300 drop-shadow-[0_0_18px_rgba(253,224,71,0.9)]"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2.2l2.95 6 6.6.96-4.78 4.66 1.13 6.58L12 17.3l-5.9 3.1 1.13-6.58L2.45 9.16l6.6-.96L12 2.2z" />
            </svg>
            <svg
              viewBox="0 0 24 24"
              className="star-pop-3 h-10 w-10 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.75)]"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2.2l2.95 6 6.6.96-4.78 4.66 1.13 6.58L12 17.3l-5.9 3.1 1.13-6.58L2.45 9.16l6.6-.96L12 2.2z" />
            </svg>
          </div>
        )}

        {/* Headline + Status Badge */}
        <div className={isVictory ? 'text-center' : 'flex items-start justify-between gap-3'}>
          <div>
            {!isVictory && (
              <span className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/18 px-2.5 py-0.5 text-xs font-black text-red-300">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden="true" />
                {reasonBadge}
              </span>
            )}
            <h2
              className={`font-display text-3xl font-black sm:text-4xl ${
                isVictory
                  ? 'bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent'
                  : 'text-white'
              }`}
              data-testid="gameover-headline"
            >
              {headline}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
              {subtitle}
            </p>
          </div>
          {!isVictory && summary.isNewBest && (
            <span className="whitespace-nowrap rounded-lg bg-amber-500/20 px-2.5 py-1 font-display text-xs font-black text-amber-300 ring-1 ring-amber-400/45 sm:text-sm">
              رقم قياسي!
            </span>
          )}
        </div>

        {/* Best Distance Badge for Victory */}
        {isVictory && summary.isNewBest && (
          <div className="mt-2.5 flex justify-center">
            <span className="rounded-lg border border-amber-400/45 bg-amber-500/20 px-3 py-0.5 text-xs font-black text-amber-200">
              رقم قياسي جديد في {BIOMES[summary.biomeId].name}!
            </span>
          </div>
        )}

        {/* Newly unlocked next world banner */}
        {summary.unlockedNextBiome && (
          <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/16 px-3.5 py-2.5 text-xs font-extrabold text-emerald-200 sm:text-sm">
            <span>تم فتح عالم جديد: {BIOMES[summary.unlockedNextBiome].name}!</span>
            <span className="font-mono-num text-emerald-300" dir="ltr">
              {BIOMES[summary.unlockedNextBiome].stageLengthMeters}m
            </span>
          </div>
        )}

        {/* Mode, World & Vehicle quiet metadata */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-400">
          <span>
            {GAME_MODES[summary.gameMode].name} · {BIOMES[summary.biomeId].name} · {VEHICLES[summary.vehicleId].name}
          </span>
          {totalRunGemsEarned > 0 && (
            <span className="rounded-md border border-cyan-400/30 bg-cyan-500/15 px-2 py-0.5 font-extrabold text-cyan-300">
              +{totalRunGemsEarned} جوهرة
            </span>
          )}
        </div>

        {/* 3 Frozen Run Metric Tiles */}
        <div className="mt-3.5 grid grid-cols-3 gap-2.5">
          <div className="carbon-subcard rounded-xl border border-white/12 p-3">
            <div className="text-[11px] font-bold text-slate-400">المسافة</div>
            <div
              className="mt-1 font-display text-2xl font-black leading-none text-white tabular-nums sm:text-3xl"
              dir="ltr"
            >
              {summary.distance}m
            </div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              الأفضل{' '}
              <span className="font-mono-num text-slate-200" dir="ltr">
                {summary.bestDistance}m
              </span>
            </div>
          </div>

          <div className="carbon-subcard rounded-xl border border-amber-400/20 p-3">
            <div className="text-[11px] font-bold text-slate-400">العملات</div>
            <div
              className="mt-1 font-display text-2xl font-black leading-none text-amber-300 tabular-nums sm:text-3xl"
              dir="ltr"
            >
              +{(coinsDoubled ? totalRunCoinsEarned * 2 : totalRunCoinsEarned).toLocaleString()}
            </div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              {coinsDoubled
                ? 'مضاعفة ×2 مفعّلة!'
                : summary.completionBonus > 0
                  ? `مكافأة +${summary.completionBonus}`
                  : `الرصيد ${totalCoins.toLocaleString()}`}
            </div>
          </div>

          <div className="carbon-subcard rounded-xl border border-sky-400/20 p-3">
            <div className="text-[11px] font-bold text-slate-400">
              {isVictory
                ? 'الجواهر'
                : summary.gameMode === 'time_attack'
                  ? 'البوابات'
                  : 'الحركات'}
            </div>
            <div
              className={`mt-1 font-display text-2xl font-black leading-none tabular-nums sm:text-3xl ${
                isVictory ? 'text-cyan-300' : 'text-emerald-300'
              }`}
              dir="ltr"
            >
              {isVictory
                ? `+${totalRunGemsEarned}`
                : summary.gameMode === 'time_attack'
                  ? summary.checkpointsPassed
                  : summary.flipsCount + summary.bigAirCount}
            </div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              {isVictory
                ? `الرصيد ${totalGems}`
                : summary.gameMode === 'time_attack'
                  ? `الجواهر ${totalGems}`
                  : `+${summary.stuntBonusCoins} مكافأة`}
            </div>
          </div>
        </div>

        {/* Primary & Secondary CTAs */}
        <div className="mt-5 flex flex-col gap-2.5">
          {/* Rewarded Video Ad Revive CTA on non-victory Game Over */}
          {!isVictory && (
            <button
              type="button"
              data-testid="ad-revive-btn"
              disabled={adBusy}
              onClick={onAdRevive}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-300/75 bg-gradient-to-l from-emerald-400 via-teal-400 to-cyan-400 px-4 py-2.5 font-display text-base font-black text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.42)] transition-all hover:brightness-105 active:scale-95 disabled:cursor-wait disabled:opacity-60 sm:text-lg"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 shrink-0"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11.1-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z" />
              </svg>
              <span>شاهد إعلان للإنعاش (+1 جوهرة / إكمال السباق)</span>
            </button>
          )}

          {/* Glowing Gem Revive CTA on non-victory Game Over */}
          {!isVictory && (
            <button
              type="button"
              data-testid="revive-btn"
              disabled={!canAffordRevive || adBusy}
              onClick={onRevive}
              className={`flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-display text-base font-black transition-all active:scale-95 sm:text-lg ${
                canAffordRevive
                  ? 'border border-cyan-200/75 bg-gradient-to-l from-cyan-300 via-sky-400 to-blue-500 text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.42)] hover:brightness-105'
                  : 'cursor-not-allowed border border-white/10 bg-slate-800/80 text-slate-400'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                <polygon points="12,2 21,9.5 12,22 3,9.5" fill="currentColor" />
              </svg>
              <span>
                إكمال السباق باستخدام {summary.reviveGemCost === 1 ? 'جوهرة' : `${summary.reviveGemCost} جواهر`}
              </span>
              {!canAffordRevive && (
                <span className="text-xs font-bold opacity-80">
                  · رصيدك {totalGems}
                </span>
              )}
            </button>
          )}

          {/* Rewarded Video Ad Double Coins x2 CTA on Stage Victory */}
          {isVictory && totalRunCoinsEarned > 0 && (
            <button
              type="button"
              data-testid="ad-double-coins-btn"
              disabled={coinsDoubled || adBusy}
              onClick={onAdDoubleCoins}
              className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-display text-base font-black transition-all active:scale-95 sm:text-lg ${
                coinsDoubled
                  ? 'cursor-default border border-emerald-400/45 bg-emerald-500/18 text-emerald-200'
                  : 'border border-amber-200/80 bg-gradient-to-l from-yellow-300 via-amber-400 to-orange-400 text-slate-950 shadow-[0_0_26px_rgba(251,191,36,0.48)] hover:brightness-105'
              }`}
            >
              {coinsDoubled ? (
                <span>تمت مضاعفة العملات ×2 ✓</span>
              ) : (
                <>
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5 shrink-0"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11.1-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z" />
                  </svg>
                  <span>مضاعفة العملات ×2 (شاهد إعلان)</span>
                </>
              )}
            </button>
          )}

          {canAdvanceToNext && nextBiome ? (
            <button
              type="button"
              data-testid="next-stage-btn"
              onClick={() => onNextStage(nextBiome)}
              className="min-h-[52px] w-full rounded-xl bg-gradient-to-l from-emerald-300 via-emerald-400 to-emerald-500 px-6 py-3 font-display text-xl font-black text-slate-950 shadow-[0_10px_26px_rgba(16,185,129,0.4)] transition-all hover:brightness-105 active:scale-95"
            >
              المرحلة التالية: {BIOMES[nextBiome].name}
            </button>
          ) : null}

          <button
            type="button"
            data-start="true"
            onClick={onTryAgain}
            className={`min-h-[48px] w-full rounded-xl px-6 py-3 font-display text-xl font-black shadow-lg transition-all active:scale-95 ${
              canAdvanceToNext || canAffordRevive
                ? 'carbon-subcard border border-white/18 text-white hover:border-amber-400/50 hover:bg-[#192534]'
                : 'bg-gradient-to-l from-amber-300 via-amber-500 to-orange-500 text-slate-950 hover:brightness-105'
            }`}
          >
            {isVictory ? 'إعادة المرحلة' : 'إعادة المحاولة'}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenGarage}
              className="carbon-subcard min-h-[44px] rounded-xl border border-sky-400/25 px-4 py-2 text-sm font-extrabold text-sky-100 transition-all hover:border-sky-400/70 hover:bg-[#192534] active:scale-95"
            >
              الكراج
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="min-h-[44px] rounded-xl border border-white/12 bg-white/5 px-4 py-2 text-sm font-bold text-slate-300 transition-all hover:bg-white/12 hover:text-white active:scale-95"
            >
              الرئيسية
            </button>
          </div>
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
