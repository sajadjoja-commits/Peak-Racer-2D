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
        {/* Cinematic Radial Vignette & Smooth Bottom Scrim (zero boxes or frames) */}
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_38%,rgba(3,6,14,0.72)_100%)]"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#03060d] via-[#050a14]/45 to-transparent"
          aria-hidden="true"
        />
        {/* Soft Ambient Horizon Accent Glow matching active stage */}
        <div
          className="absolute inset-x-0 bottom-0 h-44 opacity-30 blur-3xl"
          style={{
            background:
              mode === 'boot'
                ? 'radial-gradient(ellipse at 50% 100%, #F59E0B, transparent 70%)'
                : `radial-gradient(ellipse at 50% 100%, ${biome.accentHex}, transparent 70%)`,
          }}
          aria-hidden="true"
        />
      </div>

      {/* Clean Minimal Title Lockup */}
      <div className="relative z-10 mx-auto mb-5 flex w-full max-w-2xl flex-col items-center px-6 text-center sm:mb-7 [@media(max-height:460px)]:mb-3">
        {mode === 'boot' ? (
          <>
            <h1
              className="font-display bg-gradient-to-b from-[#FFFDF2] via-[#FDE047] to-[#EA580C] bg-clip-text text-4xl font-black leading-tight text-transparent sm:text-6xl lg:text-7xl [@media(max-height:460px)]:text-3xl"
              style={{
                filter:
                  'drop-shadow(0 6px 20px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 26px rgba(245, 158, 11, 0.35))',
              }}
            >
              قمة السرعة
            </h1>
            <div className="mt-1.5 flex items-center justify-center gap-3.5">
              <span className="h-[1.5px] w-12 rounded-full bg-gradient-to-l from-amber-300 via-amber-500/70 to-transparent sm:w-16" />
              <span className="font-mono-num text-[11px] font-black tracking-[0.38em] text-amber-100/95 hud-text-shadow sm:text-sm">
                PEAK RACER
              </span>
              <span className="h-[1.5px] w-12 rounded-full bg-gradient-to-r from-amber-300 via-amber-500/70 to-transparent sm:w-16" />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center">
            <span className="mb-1 text-[11px] font-extrabold tracking-[0.2em] text-amber-300/95 hud-text-shadow sm:text-xs">
              {stageMeta.regionLabel}
            </span>
            <h2
              className="font-display bg-gradient-to-b from-white via-amber-100 to-amber-400 bg-clip-text text-3xl font-black leading-tight text-transparent sm:text-5xl lg:text-6xl [@media(max-height:460px)]:text-2xl"
              style={{
                filter:
                  'drop-shadow(0 8px 22px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 22px rgba(245, 158, 11, 0.3))',
              }}
            >
              {biome.name}
            </h2>
          </div>
        )}
      </div>

      {/* Ultra-Clean Borderless Floating Progress Bar with Glowing Leading Energy Spark */}
      <div className="relative z-10 mx-auto w-full max-w-lg px-7 pb-6 sm:px-10 sm:pb-9 lg:pb-11 [@media(max-height:460px)]:pb-4">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-extrabold hud-text-shadow sm:text-xs">
          <span className="text-slate-100/90">{stepLabel}</span>
          <span
            className="font-mono-num text-amber-300 tabular-nums"
            dir="ltr"
            data-testid="loading-progress-pct"
          >
            {progress}%
          </span>
        </div>

        <div className="relative h-1.5 w-full rounded-full bg-white/15 sm:h-2">
          <div
            className="relative h-full overflow-hidden rounded-full bg-gradient-to-l from-[#FFFBEB] via-[#FACC15] to-[#EA580C]"
            style={{
              width: `${Math.max(progress > 0 ? 3 : 0, progress)}%`,
              boxShadow: '0 0 18px rgba(245, 158, 11, 0.9), 0 0 6px rgba(254, 240, 138, 0.85)',
            }}
          >
            <div className="loading-bar-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/75 to-transparent" />
          </div>
          {/* Bright Leading Spark Orb gliding at the active bar tip (RTL fills right-to-left) */}
          {progress > 1 && progress < 100 && (
            <span
              className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 translate-x-1/2 rounded-full bg-[#FFFBEB]"
              style={{
                right: `${Math.max(3, progress)}%`,
                boxShadow:
                  '0 0 12px 3px rgba(254, 240, 138, 0.95), 0 0 22px 6px rgba(245, 158, 11, 0.7)',
              }}
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );
};
