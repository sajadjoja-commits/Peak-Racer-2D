import React, { useEffect, useMemo, useRef, useState } from 'react';
import splashHeroImg from '../assets/images/loading_splash_hero_1798560766745.jpg';
import arabStageImg from '../assets/images/loading_stage_arab_1798560766954.jpg';
import peaksStageImg from '../assets/images/loading_stage_peaks_1798560767511.jpg';
import { getLoadingMetaForBiome, getLoadingStepLabel } from '../game/loadingMeta';
import { BIOMES } from '../game/progression';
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
  const stageMeta = getLoadingMetaForBiome(biomeId);

  const heroImage = useMemo(() => {
    if (mode === 'boot') return splashHeroImg;
    return stageMeta.theme === 'arab' ? arabStageImg : peaksStageImg;
  }, [mode, stageMeta.theme]);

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
      // Natural studio loading cadence: steady warmup, smooth hold, crisp finish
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
      className={`fixed inset-0 z-50 flex flex-col justify-end overflow-hidden bg-[#05080f] select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Full-Bleed Studio Artwork with Smooth GPU Ken Burns Drift */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={heroImage}
          alt={mode === 'boot' ? 'قمة السرعة' : biome.name}
          className="loading-kenburns h-full w-full object-cover object-center"
        />
        {/* Clean Cinematic Bottom Gradient Scrim (no boxes or frames) */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#04070e] via-[#060b14]/35 to-[#04070e]/35"
          aria-hidden="true"
        />
      </div>

      {/* Clean Minimal Title Lockup */}
      <div className="relative z-10 mx-auto mb-5 flex w-full max-w-2xl flex-col items-center px-6 text-center sm:mb-7 [@media(max-height:460px)]:mb-3.5">
        {mode === 'boot' ? (
          <>
            <h1
              className="font-display bg-gradient-to-b from-[#FFFBEB] via-[#FDE047] to-[#EA580C] bg-clip-text text-4xl font-black leading-tight text-transparent sm:text-6xl lg:text-7xl [@media(max-height:460px)]:text-3xl"
              style={{ filter: 'drop-shadow(0 8px 24px rgba(0, 0, 0, 0.92))' }}
            >
              قمة السرعة
            </h1>
            <div className="mt-1 flex items-center justify-center gap-3">
              <span className="h-[2px] w-9 rounded-full bg-gradient-to-l from-amber-400 to-transparent sm:w-12" />
              <span className="font-mono-num text-[11px] font-black tracking-[0.34em] text-amber-100/95 hud-text-shadow sm:text-sm">
                PEAK RACER
              </span>
              <span className="h-[2px] w-9 rounded-full bg-gradient-to-r from-amber-400 to-transparent sm:w-12" />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center">
            <span className="mb-1 text-[11px] font-extrabold tracking-widest text-amber-300/95 hud-text-shadow sm:text-xs">
              {stageMeta.regionLabel}
            </span>
            <h2
              className="font-display bg-gradient-to-b from-white via-amber-100 to-amber-400 bg-clip-text text-3xl font-black leading-tight text-transparent sm:text-5xl lg:text-6xl [@media(max-height:460px)]:text-2xl"
              style={{ filter: 'drop-shadow(0 8px 22px rgba(0, 0, 0, 0.92))' }}
            >
              {biome.name}
            </h2>
          </div>
        )}
      </div>

      {/* Borderless Floating Progress Bar (zero enclosing rectangle or card) */}
      <div className="relative z-10 mx-auto w-full max-w-xl px-6 pb-5 sm:px-10 sm:pb-8 lg:pb-10 [@media(max-height:460px)]:pb-4">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-extrabold hud-text-shadow sm:text-xs">
          <span className="text-slate-100/95">{stepLabel}</span>
          <span
            className="font-mono-num text-amber-300 tabular-nums"
            dir="ltr"
            data-testid="loading-progress-pct"
          >
            {progress}%
          </span>
        </div>

        <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/15 backdrop-blur-[2px] sm:h-2.5">
          <div
            className="relative h-full overflow-hidden rounded-full bg-gradient-to-l from-amber-300 via-amber-500 to-orange-500"
            style={{
              width: `${Math.max(progress > 0 ? 3 : 0, progress)}%`,
              boxShadow: '0 0 16px rgba(245, 158, 11, 0.85)',
            }}
          >
            <div className="loading-bar-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent" />
          </div>
        </div>
      </div>
    </div>
  );
};
