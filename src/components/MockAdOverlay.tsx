import React, { useEffect, useState } from 'react';
import { subscribeMockAdState, type MockAdOverlayState } from '../game/ads';

export const MockAdOverlay: React.FC = () => {
  const [adState, setAdState] = useState<MockAdOverlayState | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    return subscribeMockAdState((next) => {
      setAdState(next);
      setProgress(0);
    });
  }, []);

  useEffect(() => {
    if (!adState) return;
    let rafId = 0;
    const update = () => {
      const elapsed = Date.now() - adState.startedAt;
      const pct = Math.min(100, Math.max(0, (elapsed / adState.durationMs) * 100));
      setProgress(pct);
      if (pct < 100) {
        rafId = window.requestAnimationFrame(update);
      }
    };
    rafId = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(rafId);
  }, [adState]);

  if (!adState) return null;

  const remainingSeconds = Math.max(
    1,
    Math.ceil(((100 - progress) / 100) * (adState.durationMs / 1000))
  );
  const isRewarded = adState.kind === 'rewarded';

  return (
    <div
      dir="rtl"
      data-testid="mock-ad-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="إعلان تجريبي"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-4"
    >
      <div className="carbon-panel racing-modal-enter relative w-full max-w-md overflow-hidden rounded-2xl border border-amber-400/45 p-6 shadow-[0_0_60px_rgba(245,158,11,0.22)]">
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] ${
            isRewarded
              ? 'bg-gradient-to-l from-emerald-400 via-amber-300 to-sky-400'
              : 'bg-gradient-to-l from-sky-400 via-indigo-400 to-amber-400'
          }`}
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-2">
          <span className="anime-skew inline-flex items-center gap-1.5 rounded-lg border border-amber-400/55 bg-amber-500/18 px-2.5 py-1 text-[11px] font-black text-amber-300">
            <span className="anime-unskew inline-flex items-center gap-1.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" aria-hidden="true" />
              إعلان تجريبي · وضع الاختبار
            </span>
          </span>
          <span
            className="font-mono-num rounded-lg border border-white/15 bg-slate-900/80 px-2.5 py-1 text-xs font-extrabold text-slate-200"
            dir="ltr"
          >
            {remainingSeconds}s
          </span>
        </div>

        <div className="mt-5 flex flex-col items-center text-center">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${
              isRewarded
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                : 'border-sky-400/45 bg-sky-500/15 text-sky-300'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-8 w-8 fill-current" aria-hidden="true">
              <polygon points="8,5 20,12 8,19" />
            </svg>
          </div>

          <h3 className="mt-4 font-display text-2xl font-black text-white">
            {isRewarded ? 'إعلان مكافأة (معاينة الويب)' : 'إعلان بيني (معاينة الويب)'}
          </h3>
          <p className="mt-1.5 text-sm font-bold text-amber-200">{adState.label}</p>

          <div
            className="mt-3 flex flex-wrap items-center justify-center gap-2 font-mono-num text-[11px] text-slate-400"
          >
            <span className="rounded bg-white/6 px-2 py-0.5">
              معرّف اللعبة: <span dir="ltr">{adState.gameId}</span>
            </span>
            <span className="rounded bg-white/6 px-2 py-0.5" dir="ltr">
              {adState.placementId}
            </span>
          </div>
        </div>

        <div className="mt-6">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-[width] duration-75 ${
                isRewarded
                  ? 'bg-gradient-to-r from-emerald-400 to-amber-300'
                  : 'bg-gradient-to-r from-sky-400 to-amber-400'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-center text-xs font-semibold text-slate-400">
            {isRewarded ? 'سيتم منح المكافأة تلقائياً عند انتهاء الإعلان...' : 'جاري متابعة اللعبة...'}
          </p>
        </div>
      </div>
    </div>
  );
};
