import React, { useEffect, useMemo, useRef, useState } from 'react';
import splashHeroImg from '../assets/images/loading_splash_hero_1798560766745.jpg';
import arabStageImg from '../assets/images/loading_stage_arab_1798560766954.jpg';
import peaksStageImg from '../assets/images/loading_stage_peaks_1798560767511.jpg';
import {
  BOOT_TIPS,
  getLoadingMetaForBiome,
  getLoadingStepLabel,
  getModeBadgeLabel,
} from '../game/loadingMeta';
import { BIOMES, VEHICLES } from '../game/progression';
import type { BiomeId, GameMode, VehicleId } from '../game/types';

interface LoadingScreenProps {
  mode: 'boot' | 'race';
  biomeId: BiomeId;
  vehicleId: VehicleId;
  gameMode: GameMode;
  durationMs?: number;
  onComplete: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  mode,
  biomeId,
  vehicleId,
  gameMode,
  durationMs,
  onComplete,
}) => {
  const totalDuration = durationMs ?? (mode === 'boot' ? 3200 : 1450);
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const biome = BIOMES[biomeId];
  const vehicle = VEHICLES[vehicleId];
  const stageMeta = getLoadingMetaForBiome(biomeId);

  const heroImage = useMemo(() => {
    if (mode === 'boot') return splashHeroImg;
    return stageMeta.theme === 'arab' ? arabStageImg : peaksStageImg;
  }, [mode, stageMeta.theme]);

  const tipText = useMemo(() => {
    if (mode === 'race') return stageMeta.tip;
    const idx = Math.floor(Math.random() * BOOT_TIPS.length);
    return BOOT_TIPS[idx];
  }, [mode, stageMeta.tip]);

  const finishNow = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, 320);
  };

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      if (completedRef.current) return;
      const elapsed = now - start;
      const raw = Math.min(1, elapsed / totalDuration);
      // Natural studio loading cadence: steady warmup, realistic engine-check pause around 68-86%, crisp finish
      const eased =
        raw < 0.45
          ? (raw / 0.45) * 0.56
          : raw < 0.78
            ? 0.56 + ((raw - 0.45) / 0.33) * 0.28
            : 0.84 + ((raw - 0.78) / 0.22) * 0.16;
      const pct = Math.min(100, Math.round(eased * 100));
      setProgress(pct);

      if (raw >= 1) {
        finishNow();
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [totalDuration]);

  const stepLabel = getLoadingStepLabel(mode, progress);
  const canSkip = progress >= (mode === 'boot' ? 75 : 55) && !exiting;

  return (
    <div
      dir="rtl"
      data-testid={mode === 'boot' ? 'boot-loading-screen' : 'race-loading-screen'}
      onClick={() => {
        if (canSkip) finishNow();
      }}
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#05080f] select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Full-Bleed Studio Key Artwork with Smooth GPU Ken Burns Drift */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={heroImage}
          alt={mode === 'boot' ? 'قمة السرعة' : biome.name}
          className="loading-kenburns h-full w-full object-cover object-center"
        />
        {/* Measured Cinematic Atmospheric Scrim for Crisp Readability */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#050912] via-[#070d19]/42 to-[#050912]/72"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-l from-[#050912]/62 via-transparent to-[#050912]/42"
          aria-hidden="true"
        />
      </div>

      {/* Top Bar: Brand Watermark / Race Context Chips */}
      <div className="relative z-10 flex items-start justify-between gap-3 p-4 sm:p-7">
        {mode === 'boot' ? (
          <div className="carbon-hud flex items-center gap-2.5 rounded-xl border border-amber-400/40 px-3 py-1.5">
            <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-amber-300/80 bg-[#09111b]">
              <img
                src="./assets/cover-art.jpg"
                alt="شعار قمة السرعة"
                className="h-full w-full scale-110 object-cover object-center"
              />
            </div>
            <span className="text-xs font-extrabold tracking-wide text-amber-200 sm:text-sm">
              إصدار قمة السرعة الاحترافي
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <div className="carbon-hud flex items-center gap-2 rounded-xl border border-amber-400/40 px-3.5 py-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full shadow-[0_0_8px_currentColor]"
                style={{ backgroundColor: biome.accentHex, color: biome.accentHex }}
              />
              <span className="text-xs font-black text-amber-200 sm:text-sm">
                {getModeBadgeLabel(gameMode)}
              </span>
            </div>
            <div className="carbon-hud flex items-center gap-2 rounded-xl border border-sky-400/35 px-3.5 py-1.5">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 text-sky-300"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 17h14M6 17l1.5-5.5A2 2 0 0 1 9.4 10h5.2a2 2 0 0 1 1.9 1.5L18 17" />
                <circle cx="8" cy="17" r="2" />
                <circle cx="16" cy="17" r="2" />
              </svg>
              <span className="text-xs font-extrabold text-sky-100 sm:text-sm">
                {vehicle.name}
              </span>
            </div>
          </div>
        )}

        {canSkip && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              finishNow();
            }}
            className="carbon-hud btn-racing-metal rounded-xl border border-white/20 px-3.5 py-1.5 text-xs font-extrabold text-slate-200 transition-all hover:border-amber-400/70 hover:text-amber-200 active:scale-95"
          >
            متابعة
          </button>
        )}
      </div>

      {/* Center Dramatic Showcase Lockup */}
      <div className="relative z-10 mx-auto mt-auto mb-3 flex w-full max-w-3xl flex-col items-center px-4 text-center sm:mb-5 lg:mb-7 [@media(max-height:460px)]:mb-2">
        {mode === 'boot' ? (
          <>
            <h1
              className="font-display bg-gradient-to-b from-[#FFFBEB] via-[#FDE047] to-[#EA580C] bg-clip-text text-4xl font-black leading-tight text-transparent sm:text-6xl lg:text-7xl [@media(max-height:460px)]:text-3xl"
              style={{ filter: 'drop-shadow(0 8px 24px rgba(0, 0, 0, 0.94))' }}
            >
              قمة السرعة
            </h1>
            <div className="mt-1 flex items-center justify-center gap-3">
              <span className="h-[2.5px] w-10 rounded-full bg-gradient-to-l from-amber-400 to-transparent sm:w-12" />
              <span className="font-mono-num text-[11px] font-black tracking-[0.34em] text-sky-100 hud-text-shadow sm:text-sm">
                PEAK RACER
              </span>
              <span className="h-[2.5px] w-10 rounded-full bg-gradient-to-r from-sky-400 to-transparent sm:w-12" />
            </div>
            <p className="mt-1.5 max-w-md text-xs font-bold text-slate-100/95 hud-text-shadow sm:mt-2.5 sm:text-sm [@media(max-height:460px)]:hidden">
              تحدّي المرتفعات والصحارى والقمم الثلجية بفيزياء قيادة واقعية
            </p>
          </>
        ) : (
          <div className="flex flex-col items-center">
            <span className="mb-1 text-xs font-black tracking-widest text-amber-300/95 hud-text-shadow sm:mb-1.5 sm:text-sm">
              الاستعداد للانطلاق · {stageMeta.regionLabel}
            </span>
            <h2
              className="font-display bg-gradient-to-b from-white via-amber-100 to-amber-400 bg-clip-text text-3xl font-black leading-tight text-transparent sm:text-5xl lg:text-6xl [@media(max-height:460px)]:text-2xl"
              style={{ filter: 'drop-shadow(0 8px 22px rgba(0, 0, 0, 0.92))' }}
            >
              {biome.name}
            </h2>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:mt-3 sm:gap-2.5">
              {gameMode === 'stages' && (
                <div className="carbon-hud flex items-center gap-1.5 rounded-xl border border-amber-400/35 px-3 py-1 text-xs font-extrabold text-amber-200 sm:text-sm">
                  <span>المسافة المطلوبة:</span>
                  <span className="font-mono-num text-white" dir="ltr">
                    {biome.stageLengthMeters}m
                  </span>
                </div>
              )}
              <div className="carbon-hud flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-1 text-xs font-extrabold text-slate-200 sm:text-sm">
                <span>المركبة:</span>
                <span className="text-sky-300">{vehicle.name}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Dock: Pro Tip + Glowing Racing Progress Bar */}
      <div className="relative z-10 mx-auto w-full max-w-2xl px-4 pb-3 sm:px-8 sm:pb-6 lg:pb-8 [@media(max-height:460px)]:pb-2.5">
        <div className="carbon-panel rounded-2xl border border-white/16 px-3.5 py-2.5 sm:px-5 sm:py-4">
          {/* Pro Tip Row */}
          <div className="mb-3 flex items-center gap-2.5 border-b border-white/10 pb-2.5 text-right">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/18 text-amber-300 ring-1 ring-amber-400/40">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
              </svg>
            </span>
            <p className="text-xs font-bold leading-relaxed text-slate-200 sm:text-[13px]">
              <span className="ml-1.5 font-black text-amber-300">نصيحة القيادة:</span>
              {tipText}
            </p>
          </div>

          {/* Progress Status & Percentage */}
          <div className="mb-2 flex items-center justify-between gap-2 text-xs font-extrabold sm:text-sm">
            <span className="text-slate-100">{stepLabel}</span>
            <span
              className="font-mono-num text-amber-300 tabular-nums"
              dir="ltr"
              data-testid="loading-progress-pct"
            >
              {progress}%
            </span>
          </div>

          {/* Animated Metallic Progress Track (locked 1:1 with rAF progress, no transition lag) */}
          <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-slate-950/90 ring-1 ring-white/15 sm:h-4">
            <div
              className="relative h-full overflow-hidden rounded-full bg-gradient-to-l from-amber-300 via-amber-500 to-orange-500"
              style={{
                width: `${Math.max(progress > 0 ? 4 : 0, progress)}%`,
                boxShadow: '0 0 18px rgba(245, 158, 11, 0.78)',
              }}
            >
              <div className="loading-bar-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/55 to-transparent" />
            </div>
            {/* Racing Gauge Tick Marks */}
            <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-black/40" />
            <div className="pointer-events-none absolute inset-y-0 left-2/4 w-px bg-black/40" />
            <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-black/40" />
          </div>
        </div>
      </div>
    </div>
  );
};
