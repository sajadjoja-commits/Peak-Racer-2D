import React, { useEffect, useState } from 'react';
import {
  BIOME_ORDER,
  canClaimDailyReward,
  computePlayerLevel,
  countClaimableDailyMissions,
  DAILY_REWARD_SCHEDULE,
  getDailyMissionProgress,
  getDailyMissionsForDate,
  getMilestoneProgress,
  getNextDailyRewardCoins,
  getStageStars,
  isDailyMissionClaimed,
  isDailyMissionCompleted,
  isMilestoneUnlocked,
  MILESTONES,
  VEHICLE_ORDER,
} from '../game/progression';
import type { SaveData } from '../game/types';
import { StudioModalBackdrop } from './StudioModalBackdrop';

type RewardsTab = 'missions' | 'daily' | 'achievements';

interface DailyRewardModalProps {
  save: SaveData;
  initialTab?: RewardsTab;
  onClaimDaily: () => void;
  onClaimDailyMission: (missionId: string) => void;
  onClaimMilestone: (milestoneId: string) => void;
  onClose: () => void;
}

export const DailyRewardModal: React.FC<DailyRewardModalProps> = ({
  save,
  initialTab = 'missions',
  onClaimDaily,
  onClaimDailyMission,
  onClaimMilestone,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<RewardsTab>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const dailyReady = canClaimDailyReward(save);
  const nextDailyReward = getNextDailyRewardCoins(save);
  const nextDailyHasGem = (save.dailyStreak + 1) % 3 === 0;
  const currentCycleIndex = save.dailyStreak % DAILY_REWARD_SCHEDULE.length;
  const playerLevel = computePlayerLevel(save);

  const dailyMissions = getDailyMissionsForDate();
  const claimableMissions = countClaimableDailyMissions(save);

  const totalStarsEarned = BIOME_ORDER.reduce((sum, b) => sum + getStageStars(save, b), 0);
  const maxStars = BIOME_ORDER.length * 3;
  const claimableMilestones = MILESTONES.filter(
    (m) => !save.claimedMilestones.includes(m.id) && isMilestoneUnlocked(save, m)
  ).length;

  return (
    <StudioModalBackdrop
      ariaLabel="المهام اليومية والمكافآت"
      testId="rewards-modal"
      accent={activeTab === 'achievements' ? 'sky' : 'amber'}
    >
      <div className="carbon-panel racing-modal-enter relative flex max-h-[92dvh] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border border-amber-400/32 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-sky-400"
          aria-hidden="true"
        />

        {/* Compact Top Bar + 3 Game Tabs */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#090F18]/92 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-2">
            <h2 className="anime-skew rounded-md border border-amber-400/55 bg-amber-500/18 px-2.5 py-0.5 font-display text-sm font-black text-white sm:text-base">
              <span className="anime-unskew block">مركز المهام</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              className="flex items-center gap-0.5 rounded-xl border border-white/12 bg-[#070B12] p-0.5"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'missions'}
                data-testid="tab-missions"
                onClick={() => setActiveTab('missions')}
                className={`relative flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition-all active:scale-95 ${
                  activeTab === 'missions'
                    ? 'bg-gradient-to-l from-rose-400 to-amber-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span>المهام اليومية</span>
                {claimableMissions > 0 && activeTab !== 'missions' && (
                  <span className="font-mono-num flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-black text-slate-950">
                    {claimableMissions}
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'daily'}
                data-testid="tab-daily"
                onClick={() => setActiveTab('daily')}
                className={`relative flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition-all active:scale-95 ${
                  activeTab === 'daily'
                    ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span>الدخول اليومي</span>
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
                className={`relative flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition-all active:scale-95 ${
                  activeTab === 'achievements'
                    ? 'bg-gradient-to-l from-sky-400 to-blue-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span>الإنجازات</span>
                {claimableMilestones > 0 && activeTab !== 'achievements' && (
                  <span className="font-mono-num flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-400 px-1 text-[9px] font-black text-slate-950">
                    {claimableMilestones}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المكافآت"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/6 text-slate-200 transition-all hover:border-amber-400/60 hover:text-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Game Card Deck Area */}
        <div className="flex flex-1 flex-col justify-center overflow-hidden p-3 sm:p-4">
          {/* TAB 1: DAILY MISSIONS — 3 Side-by-Side Racing Quest Cards */}
          {activeTab === 'missions' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                <span>أكمل مهام اليوم السريعة واحصل على جواهر وعملات فورية</span>
                <span className="font-mono-num rounded-md border border-cyan-400/35 bg-cyan-500/12 px-2 py-0.5 text-[10px] font-black text-cyan-200">
                  تتجدد يومياً
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {dailyMissions.map((m, idx) => {
                  const progress = getDailyMissionProgress(save, m);
                  const completed = isDailyMissionCompleted(save, m);
                  const claimed = isDailyMissionClaimed(save, m.id);
                  const pct = Math.min(100, Math.round((progress / m.target) * 100));

                  return (
                    <div
                      key={m.id}
                      data-testid={`daily-mission-card-${m.id}`}
                      style={{ animationDelay: `${idx * 45}ms` }}
                      className={`carbon-subcard card-stagger relative flex flex-col justify-between overflow-hidden rounded-xl border p-3 transition-all ${
                        completed && !claimed
                          ? 'border-emerald-400/75 shadow-[0_0_24px_rgba(16,185,129,0.25)]'
                          : claimed
                            ? 'border-emerald-400/30 opacity-85'
                            : 'border-white/12'
                      }`}
                    >
                      <div
                        className="absolute inset-x-0 top-0 h-[3px]"
                        style={{ backgroundColor: m.accentColor }}
                        aria-hidden="true"
                      />

                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="rounded bg-white/8 px-1.5 py-0.5 text-[9px] font-black text-slate-300">
                            مهمة #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="font-mono-num rounded bg-amber-500/18 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                              +{m.rewardCoins}
                            </span>
                            {m.rewardGems > 0 && (
                              <span className="font-mono-num rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-black text-cyan-200">
                                +{m.rewardGems} ♦
                              </span>
                            )}
                          </div>
                        </div>

                        <h3 className="mt-2 font-display text-sm font-black leading-snug text-white">
                          {m.title}
                        </h3>

                        {/* Slim Progress Meter */}
                        <div className="mt-3">
                          <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
                            <span className="text-slate-400">التقدم</span>
                            <span className="font-mono-num text-white" dir="ltr">
                              {progress} / {m.target}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/95">
                            <div
                              className="h-full rounded-full transition-[width]"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: completed ? '#22C55E' : m.accentColor,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid={`claim-mission-${m.id}`}
                        disabled={!completed || claimed}
                        onClick={() => onClaimDailyMission(m.id)}
                        className={`mt-3 min-h-[34px] w-full rounded-lg px-3 py-1.5 text-xs font-black transition-all active:scale-95 ${
                          claimed
                            ? 'cursor-default border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                            : completed
                              ? 'bg-gradient-to-l from-emerald-400 to-teal-400 text-slate-950 shadow-lg hover:brightness-105'
                              : 'cursor-not-allowed border border-white/10 bg-slate-800/80 text-slate-400'
                        }`}
                      >
                        {claimed ? 'تم الاستلام ✓' : completed ? 'استلام الجائزة' : `${pct}% قيد التقدم`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: 7-DAY DAILY LOGIN DECK */}
          {activeTab === 'daily' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-[#0C1420]/90 px-3.5 py-2.5">
                <div>
                  <div className="font-display text-sm font-black text-amber-300 sm:text-base">
                    سلسلة الدخول اليومي · {save.dailyStreak} يوم
                  </div>
                  <div className="text-[11px] font-bold text-slate-300">
                    جوهرة مجانية كل 3 أيام متتالية!
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="claim-daily-btn"
                  disabled={!dailyReady}
                  onClick={onClaimDaily}
                  className={`min-h-[36px] rounded-xl px-4 py-1.5 text-xs font-black transition-all active:scale-95 sm:text-sm ${
                    dailyReady
                      ? 'btn-racing-primary text-slate-950 shadow-lg'
                      : 'cursor-default border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {dailyReady
                    ? `استلام +${nextDailyReward}${nextDailyHasGem ? ' و +1 ♦' : ''}`
                    : 'تم الاستلام اليوم ✓'}
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {DAILY_REWARD_SCHEDULE.map((coins, idx) => {
                  const isClaimedInCycle = dailyReady
                    ? idx < currentCycleIndex
                    : save.dailyStreak > 0 && idx <= (save.dailyStreak - 1) % 7;
                  const isToday = dailyReady && idx === currentCycleIndex;
                  const hasBonusGem = (idx + 1) % 3 === 0;
                  return (
                    <div
                      key={idx}
                      className={`relative flex flex-col items-center justify-center rounded-xl border px-1 py-2.5 text-center transition-all ${
                        isToday
                          ? 'border-amber-400 bg-gradient-to-b from-amber-500/28 to-amber-600/12 text-amber-200 shadow-[0_0_18px_rgba(245,158,11,0.3)]'
                          : isClaimedInCycle
                            ? 'border-emerald-400/40 bg-emerald-500/14 text-emerald-300'
                            : 'border-white/10 bg-[#0A111B] text-slate-400'
                      }`}
                    >
                      <span className="text-[9px] font-extrabold">
                        {isToday ? 'اليوم!' : `يوم ${idx + 1}`}
                      </span>
                      <span className="font-mono-num mt-1 text-xs font-black text-white sm:text-sm">
                        {coins}
                      </span>
                      {hasBonusGem ? (
                        <span className="mt-1 rounded bg-cyan-500/25 px-1 py-0.5 text-[8px] font-black text-cyan-200">
                          +1 ♦
                        </span>
                      ) : (
                        <span className="mt-1 text-[8px] font-bold text-amber-300/80">
                          {isClaimedInCycle ? '✓' : 'عملة'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: PROFILE STRIP + HORIZONTAL ACHIEVEMENT CARDS */}
          {activeTab === 'achievements' && (
            <div className="flex flex-col gap-2.5">
              {/* Compact Profile Telemetry Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/30 bg-[#0B1422]/92 px-3 py-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-300 to-blue-600 font-mono-num text-base font-black text-slate-950">
                    {playerLevel.level}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-black text-white">
                      <span>المستوى {playerLevel.level}</span>
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-200">
                        {playerLevel.rankTitle}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-800 sm:w-40">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-sky-300 to-blue-500"
                          style={{ width: `${Math.max(8, playerLevel.progressPct)}%` }}
                        />
                      </div>
                      <span className="font-mono-num text-[10px] font-bold text-slate-400" dir="ltr">
                        {playerLevel.currentLevelXp}/{playerLevel.nextLevelXp} XP
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[10px] font-black">
                  <span className="rounded-lg border border-amber-400/30 bg-amber-500/12 px-2 py-1 text-amber-300">
                    ★ {totalStarsEarned}/{maxStars}
                  </span>
                  <span className="rounded-lg border border-white/12 bg-white/6 px-2 py-1 text-white" dir="ltr">
                    {save.bestDistance}m
                  </span>
                  <span className="rounded-lg border border-sky-400/30 bg-sky-500/12 px-2 py-1 text-sky-200">
                    {save.unlockedVehicles.length}/{VEHICLE_ORDER.length} سيارات
                  </span>
                </div>
              </div>

              {/* Horizontal Snap-Scrolling Achievement Cards */}
              <div className="modal-scroll flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1.5">
                {MILESTONES.map((m) => {
                  const progress = getMilestoneProgress(save, m);
                  const unlocked = isMilestoneUnlocked(save, m);
                  const claimed = save.claimedMilestones.includes(m.id);
                  const pct = Math.min(100, Math.round((progress / m.targetValue) * 100));
                  const unit = m.targetType === 'distance' ? 'm' : '';

                  return (
                    <div
                      key={m.id}
                      className={`carbon-subcard flex w-[186px] shrink-0 snap-start flex-col justify-between rounded-xl border p-3 ${
                        unlocked && !claimed
                          ? 'border-emerald-400/65 shadow-[0_0_18px_rgba(16,185,129,0.2)]'
                          : 'border-white/12'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono-num rounded bg-amber-500/18 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                            +{m.rewardCoins}
                          </span>
                          <span className="font-mono-num rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-black text-cyan-200">
                            +{m.rewardGems} ♦
                          </span>
                        </div>
                        <h4 className="mt-2 font-display text-xs font-black text-white">
                          {m.title}
                        </h4>
                        <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">
                          {m.description}
                        </p>
                      </div>

                      <div className="mt-2.5">
                        <div className="mb-1 flex items-center justify-between font-mono-num text-[9px] font-bold text-slate-300" dir="ltr">
                          <span>
                            {Math.min(progress, m.targetValue)}
                            {unit}/{m.targetValue}
                            {unit}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: claimed || unlocked ? '#22C55E' : '#F59E0B',
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!unlocked || claimed}
                          onClick={() => onClaimMilestone(m.id)}
                          className={`mt-2 min-h-[28px] w-full rounded-lg px-2 py-1 text-[11px] font-black transition-all active:scale-95 ${
                            claimed
                              ? 'cursor-default border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                              : unlocked
                                ? 'bg-emerald-500 text-slate-950 shadow'
                                : 'cursor-not-allowed bg-slate-800 text-slate-500'
                          }`}
                        >
                          {claimed ? 'مكتمل ✓' : unlocked ? 'استلام' : 'قيد التقدم'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
