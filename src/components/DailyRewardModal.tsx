import React, { useEffect, useState } from 'react';
import {
  BIOME_ORDER,
  canClaimDailyReward,
  computePlayerLevel,
  DAILY_REWARD_SCHEDULE,
  getMilestoneProgress,
  getNextDailyRewardCoins,
  getStageStars,
  isMilestoneUnlocked,
  MILESTONES,
  VEHICLE_ORDER,
} from '../game/progression';
import type { SaveData } from '../game/types';
import { StudioModalBackdrop } from './StudioModalBackdrop';

interface DailyRewardModalProps {
  save: SaveData;
  initialTab?: 'daily' | 'achievements';
  onClaimDaily: () => void;
  onClaimMilestone: (milestoneId: string) => void;
  onClose: () => void;
}

export const DailyRewardModal: React.FC<DailyRewardModalProps> = ({
  save,
  initialTab = 'daily',
  onClaimDaily,
  onClaimMilestone,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'daily' | 'achievements'>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const dailyReady = canClaimDailyReward(save);
  const nextDailyReward = getNextDailyRewardCoins(save);
  const nextDailyHasGem = (save.dailyStreak + 1) % 3 === 0;
  const currentCycleIndex = save.dailyStreak % DAILY_REWARD_SCHEDULE.length;
  const playerLevel = computePlayerLevel(save);

  const totalStarsEarned = BIOME_ORDER.reduce((sum, b) => sum + getStageStars(save, b), 0);
  const maxStars = BIOME_ORDER.length * 3;
  const claimableMilestones = MILESTONES.filter(
    (m) => !save.claimedMilestones.includes(m.id) && isMilestoneUnlocked(save, m)
  ).length;

  return (
    <StudioModalBackdrop
      ariaLabel="المكافآت اليومية والإنجازات"
      testId="rewards-modal"
      accent={activeTab === 'daily' ? 'amber' : 'sky'}
    >
      <div className="carbon-panel racing-modal-enter relative flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/28">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-sky-400"
          aria-hidden="true"
        />
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0A1019]/85 px-3.5 py-2 sm:gap-3 sm:px-5 sm:py-3">
          <div>
            <h2 className="anime-skew inline-block rounded-lg border border-amber-400/50 bg-amber-500/18 px-2.5 py-0.5 font-display text-base font-black text-white sm:text-xl lg:text-2xl">
              <span className="anime-unskew block">
                {activeTab === 'daily' ? 'المكافأة اليومية' : 'الملف الشخصي والإنجازات'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 [@media(max-height:460px)]:hidden">
              {activeTab === 'daily'
                ? 'سجّل دخولك يومياً لجمع العملات الذهبية والجواهر النادرة'
                : 'تتبع مستواك ونجومك وأكمل الإنجازات لحصد المكافآت'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Tab Switcher */}
            <div
              className="flex items-center gap-0.5 rounded-xl border border-white/12 bg-[#080C12] p-0.5 sm:gap-1 sm:p-1"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'daily'}
                data-testid="tab-daily"
                onClick={() => setActiveTab('daily')}
                className={`relative flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-all active:scale-95 sm:min-h-[34px] sm:px-3.5 sm:text-xs ${
                  activeTab === 'daily'
                    ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span>المكافأة اليومية</span>
                {dailyReady && activeTab !== 'daily' && (
                  <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'achievements'}
                data-testid="tab-achievements"
                onClick={() => setActiveTab('achievements')}
                className={`relative flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-all active:scale-95 sm:min-h-[34px] sm:px-3.5 sm:text-xs ${
                  activeTab === 'achievements'
                    ? 'bg-gradient-to-l from-sky-400 to-blue-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span>الإنجازات والملف</span>
                {claimableMilestones > 0 && activeTab !== 'achievements' && (
                  <span className="font-mono-num flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-black text-slate-950">
                    {claimableMilestones}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المكافآت"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 transition-all hover:border-amber-400/50 hover:text-white active:scale-95 sm:h-9 sm:w-9"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="modal-scroll flex-1 space-y-3.5 overflow-y-auto p-3.5 sm:space-y-5 sm:p-5">
          {activeTab === 'daily' ? (
            <>
              {/* 7-Day Daily Bonus Card */}
              <section className="carbon-subcard rounded-2xl border border-amber-400/30 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-black text-amber-300">
                      مكافأة الدخول اليومي
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-300">
                      سلسلة الحضور الحالية:{' '}
                      <span className="font-mono-num font-black text-white">{save.dailyStreak}</span> أيام · جوهرة مجانية كل 3 أيام!
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="claim-daily-btn"
                    disabled={!dailyReady}
                    onClick={onClaimDaily}
                    className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-black transition-all active:scale-95 ${
                      dailyReady
                        ? 'bg-gradient-to-l from-amber-300 via-amber-500 to-orange-500 text-slate-950 shadow-[0_8px_20px_rgba(245,158,11,0.35)] hover:brightness-105'
                        : 'cursor-default border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {dailyReady
                      ? `استلام +${nextDailyReward} عملة${nextDailyHasGem ? ' +1 جوهرة' : ''}`
                      : 'تم الاستلام اليوم ✓'}
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
                  {DAILY_REWARD_SCHEDULE.map((coins, idx) => {
                    const isClaimedInCycle = dailyReady
                      ? idx < currentCycleIndex
                      : save.dailyStreak > 0 && idx <= (save.dailyStreak - 1) % 7;
                    const isToday = dailyReady && idx === currentCycleIndex;
                    const hasBonusGem = (idx + 1) % 3 === 0;
                    return (
                      <div
                        key={idx}
                        style={{ animationDelay: `${idx * 35}ms` }}
                        className={`card-stagger relative flex flex-col items-center justify-center rounded-xl border px-1 py-2.5 text-center transition-colors ${
                          isToday
                            ? 'border-amber-400 bg-gradient-to-b from-amber-500/28 to-amber-600/12 text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.3)]'
                            : isClaimedInCycle
                              ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                              : 'border-white/10 bg-[#0B121B] text-slate-400'
                        }`}
                      >
                        {isToday && (
                          <span className="mb-0.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                            اليوم
                          </span>
                        )}
                        <span className="text-[10px] font-bold">اليوم {idx + 1}</span>
                        <span className="font-mono-num mt-1 text-xs font-black text-white sm:text-sm">
                          {coins}
                        </span>
                        {hasBonusGem && (
                          <span className="mt-1 rounded bg-cyan-500/20 px-1 py-0.5 text-[9px] font-extrabold text-cyan-300">
                            +1 جوهرة
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Quick Preview Link to Achievements */}
              <div className="carbon-subcard flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/20 p-4">
                <div>
                  <div className="font-display text-lg font-extrabold text-white">
                    إنجازات المسافة والمراحل
                  </div>
                  <div className="text-xs text-slate-400">
                    أكملت {save.claimedMilestones.length} من أصل {MILESTONES.length} إنجازاً
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('achievements')}
                  className="min-h-[40px] rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-xs font-extrabold text-sky-200 transition-all hover:bg-sky-500/25 active:scale-95"
                >
                  عرض جميع الإنجازات
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Player Level & Career Summary Banner */}
              <section className="carbon-subcard rounded-2xl border border-sky-400/30 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-300 via-sky-500 to-blue-600 font-mono-num text-2xl font-black text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.45)]">
                      {playerLevel.level}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-xl font-black text-white">
                          المستوى {playerLevel.level}
                        </h3>
                        <span className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-xs font-extrabold text-sky-200">
                          {playerLevel.rankTitle}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2.5">
                        <div className="h-2.5 w-40 overflow-hidden rounded-full bg-slate-800 sm:w-56">
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-sky-300 to-blue-500"
                            style={{ width: `${Math.max(6, playerLevel.progressPct)}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-xs font-bold text-slate-300" dir="ltr">
                          {playerLevel.currentLevelXp} / {playerLevel.nextLevelXp} XP
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Career Mini Metrics */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-white/10 bg-[#0A111A] px-3 py-2 text-center">
                      <div className="text-[10px] font-bold text-slate-400">النجوم</div>
                      <div className="font-mono-num mt-0.5 text-sm font-black text-amber-300" dir="ltr">
                        {totalStarsEarned}/{maxStars}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#0A111A] px-3 py-2 text-center">
                      <div className="text-[10px] font-bold text-slate-400">أفضل مسافة</div>
                      <div className="font-mono-num mt-0.5 text-sm font-black text-white" dir="ltr">
                        {save.bestDistance}m
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#0A111A] px-3 py-2 text-center">
                      <div className="text-[10px] font-bold text-slate-400">المركبات</div>
                      <div className="font-mono-num mt-0.5 text-sm font-black text-sky-300" dir="ltr">
                        {save.unlockedVehicles.length}/{VEHICLE_ORDER.length}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Distance & Stage Milestones List */}
              <section>
                <h3 className="mb-3 font-display text-lg font-black text-white">
                  إنجازات المسافة والمراحل
                </h3>
                <div className="space-y-2.5">
                  {MILESTONES.map((m, idx) => {
                    const progress = getMilestoneProgress(save, m);
                    const unlocked = isMilestoneUnlocked(save, m);
                    const claimed = save.claimedMilestones.includes(m.id);
                    const pct = Math.min(100, Math.round((progress / m.targetValue) * 100));
                    const unit = m.targetType === 'distance' ? 'm' : '';

                    return (
                      <div
                        key={m.id}
                        style={{ animationDelay: `${Math.min(idx * 40, 240)}ms` }}
                        className={`carbon-subcard card-stagger flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                          unlocked && !claimed
                            ? 'border-emerald-400/45 shadow-[0_0_18px_rgba(16,185,129,0.18)]'
                            : 'border-white/10'
                        }`}
                      >
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-display text-lg font-extrabold text-white">
                              {m.title}
                            </h4>
                            <span className="font-mono-num rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-300">
                              +{m.rewardCoins} عملة
                            </span>
                            <span className="font-mono-num rounded-md bg-cyan-500/15 px-2 py-0.5 text-xs font-bold text-cyan-300">
                              +{m.rewardGems} جوهرة
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-400">{m.description}</p>
                          <div className="mt-2.5 flex items-center gap-2.5">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: claimed || unlocked ? '#22C55E' : '#F59E0B',
                                }}
                              />
                            </div>
                            <span className="font-mono-num text-[11px] font-bold text-slate-300" dir="ltr">
                              {Math.min(progress, m.targetValue)}
                              {unit} / {m.targetValue}
                              {unit}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!unlocked || claimed}
                          onClick={() => onClaimMilestone(m.id)}
                          className={`min-h-[40px] shrink-0 rounded-xl px-4 py-2 text-xs font-extrabold transition-all active:scale-95 sm:text-sm ${
                            claimed
                              ? 'cursor-default border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                              : unlocked
                                ? 'bg-emerald-500 text-slate-950 shadow-lg hover:bg-emerald-400'
                                : 'cursor-not-allowed bg-slate-800 text-slate-500'
                          }`}
                        >
                          {claimed ? 'مكتمل ✓' : unlocked ? 'استلام المكافأة' : 'قيد التقدم'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
