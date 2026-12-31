import React from 'react';
import { GADGETS } from '../game/progression';
import type {
  CameraViewMode,
  ControlSize,
  GadgetId,
  HudSnapshot,
  InputState,
  WeatherKind,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  equippedGadget: GadgetId;
  muted: boolean;
  cameraMode: CameraViewMode;
  controlSize?: ControlSize;
  activeInput: InputState;
  onPedalChange: (key: keyof InputState, pressed: boolean) => void;
  onToggleCameraMode: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

const WEATHER_LABELS: Record<WeatherKind, string> = {
  clear: 'سماء صافية',
  dust: 'رياح رملية',
  rain: 'أمطار',
  snow: 'ثلوج',
};

const DIAL_TICKS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export const GameHud: React.FC<GameHudProps> = React.memo(
  ({
    hud,
    equippedGadget,
    muted,
    cameraMode,
    controlSize = 'standard',
    activeInput,
    onPedalChange,
    onToggleCameraMode,
    onToggleMute,
    onPause,
    onRestart,
  }) => {
    const isLargeControls = controlSize === 'large';

    // Sleek, ergonomic touch pedals — lightweight on mobile landscape, spacious on desktop
    const pedalSizeClass = isLargeControls
      ? 'h-[78px] w-[84px] sm:h-[86px] sm:w-[92px] lg:h-[112px] lg:w-[116px]'
      : 'h-[66px] w-[72px] sm:h-[74px] sm:w-[80px] lg:h-[98px] lg:w-[102px]';

    const nitroSizeClass = isLargeControls
      ? 'h-[60px] w-[62px] sm:h-[66px] sm:w-[68px] lg:h-[78px] lg:w-[80px]'
      : 'h-[52px] w-[56px] sm:h-[58px] sm:w-[62px] lg:h-[70px] lg:w-[74px]';

    const fuelPct = Math.max(0, Math.min(100, Math.round(hud.fuelRatio * 100)));
    const fuelColor =
      hud.fuelRatio < 0.25 ? '#EF4444' : hud.fuelRatio < 0.5 ? '#F59E0B' : '#22C55E';
    const nitroPct = Math.max(0, Math.min(100, Math.round(hud.nitroCharge * 100)));
    const stagePct =
      hud.stageLength > 0 ? Math.min(100, Math.round((hud.distance / hud.stageLength) * 100)) : 0;

    const rpmClamped = Math.max(0, Math.min(1, hud.rpm));
    const needleDeg = -108 + rpmClamped * 216;
    const needleGlowColor = hud.nitroActive
      ? '#38BDF8'
      : rpmClamped > 0.78
        ? '#EF4444'
        : '#F59E0B';
    const gadgetCfg = GADGETS[equippedGadget];

    const bindTouchPedal = (key: keyof InputState) => ({
      onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
      },
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onPedalChange(key, true);
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        onPedalChange(key, false);
      },
      onPointerCancel: () => onPedalChange(key, false),
      onLostPointerCapture: () => onPedalChange(key, false),
    });

    return (
      <div
        dir="ltr"
        onContextMenu={(e) => e.preventDefault()}
        className="safe-screen-pad pointer-events-none fixed inset-0 z-20 flex select-none flex-col justify-between p-2 sm:p-3 lg:p-4"
      >
        {/* TOP PERIMETER: Slim Floating Telemetry Strip (left) · Stunt Popup (center) · Compact Utilities (right) */}
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left Ultra-Slim Translucent Telemetry (replaces bulky dark box) */}
          <div className="flex flex-col items-start gap-1">
            {/* Row 1: Single sleek translucent bar with Fuel + Distance */}
            <div className="hud-glass flex items-center gap-2 rounded-xl border border-white/15 px-2 py-1 sm:gap-2.5 sm:px-2.5 sm:py-1.5 lg:gap-3 lg:px-3.5">
              {/* Compact Fuel Icon + Slim Bar */}
              <div className="flex items-center gap-1.5">
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border sm:h-7 sm:w-7 ${
                    hud.lowFuel
                      ? 'animate-fuel-alert border-red-400/80 bg-red-950/80'
                      : 'border-red-500/35 bg-red-950/45'
                  }`}
                >
                  <svg viewBox="0 0 28 28" className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden="true">
                    <path d="M19 8.5L23.2 4.3" stroke="#FACC15" strokeWidth="3" strokeLinecap="round" />
                    <path d="M8 8V5.5h7V8" fill="none" stroke="#DC2626" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    <rect x="4.5" y="7.5" width="16" height="17" rx="3" fill="#EF4444" stroke="#18181B" strokeWidth="1.6" />
                    <rect x="7" y="14.2" width="11" height="4" rx="1" fill="#FACC15" />
                  </svg>
                </div>

                <div className="flex w-[66px] flex-col gap-0.5 sm:w-[86px] lg:w-[112px]">
                  <div className="flex items-center justify-between text-[9px] font-extrabold leading-none sm:text-[10px]">
                    <span className="font-mono-num text-white">{fuelPct}%</span>
                    <span
                      dir="rtl"
                      className={hud.lowFuel ? 'animate-fuel-alert text-red-300' : 'text-slate-300'}
                    >
                      {hud.outOfFuelCoasting ? 'فارغ' : hud.lowFuel ? 'منخفض!' : 'وقود'}
                    </span>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-white/15 sm:h-2.5">
                    <div
                      className="h-full rounded-full transition-[width] duration-100"
                      style={{
                        width: `${fuelPct}%`,
                        backgroundColor: fuelColor,
                        boxShadow: hud.lowFuel
                          ? '0 0 10px rgba(239,68,68,0.9)'
                          : `0 0 8px ${fuelColor}66`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <span className="h-5 w-px bg-white/15" aria-hidden="true" />

              {/* Distance */}
              <div className="flex shrink-0 items-baseline gap-0.5 whitespace-nowrap">
                <span
                  className="font-mono-num text-sm font-black leading-none text-white tabular-nums sm:text-base lg:text-xl"
                  data-testid="hud-distance"
                >
                  {hud.distance}m
                </span>
                {(hud.gameMode === 'stages' || hud.gameMode === 'hazards') && (
                  <span className="font-mono-num text-[9px] font-semibold text-slate-300/85 tabular-nums sm:text-[10px] lg:text-xs">
                    /{hud.stageLength}m
                  </span>
                )}
              </div>

              <span className="h-5 w-px bg-white/15" aria-hidden="true" />

              {/* Live Run Coins Counter */}
              <div
                className="flex shrink-0 items-center gap-1 whitespace-nowrap"
                data-testid="hud-run-coins"
              >
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
                <span className="font-mono-num text-xs font-black leading-none text-amber-300 tabular-nums sm:text-sm">
                  +{hud.runCoins}
                </span>
              </div>
            </div>

            {/* Row 2: Ultra-slim transparent status strip (Stage progress + Live Rival Pin + Perk + Hazards) */}
            <div className="flex flex-wrap items-center gap-1.5 px-1">
              {(hud.gameMode === 'stages' || hud.gameMode === 'hazards') && (
                <div
                  className={`hud-glass flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${
                    hud.gameMode === 'hazards' ? 'border-rose-400/45' : 'border-white/12'
                  }`}
                >
                  <div className="relative h-1.5 w-16 rounded-full bg-slate-800/90 sm:w-24">
                    <div
                      className={`h-full rounded-full transition-[width] duration-150 ${
                        hud.gameMode === 'hazards'
                          ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                          : 'bg-gradient-to-r from-amber-400 to-emerald-400'
                      }`}
                      style={{ width: `${stagePct}%` }}
                    />
                    {/* Live Crimson AI Rival Pin on Track Bar */}
                    {hud.rivalProgressRatio !== null && (
                      <span
                        className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 ring-1 ring-white/90"
                        style={{ left: `${Math.round(hud.rivalProgressRatio * 100)}%` }}
                        aria-hidden="true"
                      />
                    )}
                    {/* Live Gold/Cyan Player Pin on Track Bar */}
                    <span
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.9)] ring-1 ring-slate-950"
                      style={{ left: `${stagePct}%` }}
                      aria-hidden="true"
                    />
                  </div>
                  <span dir="rtl" className="text-[10px] font-extrabold leading-none text-slate-100">
                    {hud.gameMode === 'hazards' ? `مخاطر · ${hud.stageName}` : hud.stageName}
                  </span>
                </div>
              )}

              {hud.gameMode === 'endless' && (
                <div
                  dir="rtl"
                  className="hud-glass flex items-center gap-1.5 rounded-full border border-sky-400/25 px-2 py-0.5 text-[10px] font-bold"
                >
                  <span className="text-sky-200">{hud.stageName}</span>
                  <span className="text-slate-300">· {WEATHER_LABELS[hud.activeWeather]}</span>
                </div>
              )}

              {hud.gameMode === 'time_attack' && (
                <div className="hud-glass flex items-center gap-1.5 rounded-full border border-rose-400/35 px-2 py-0.5">
                  <span
                    data-testid="hud-timer"
                    className={`font-mono-num text-[11px] font-black tabular-nums ${
                      hud.lowTime ? 'animate-fuel-alert text-red-300' : 'text-rose-200'
                    }`}
                  >
                    {hud.timeRemaining.toFixed(1)}s
                  </span>
                  <span dir="rtl" className="text-[10px] font-bold text-cyan-200">
                    البوابة {hud.nextCheckpointMeters}m
                  </span>
                </div>
              )}

              {/* Subtle inline Vehicle Special Perk pill */}
              <div
                dir="rtl"
                data-testid="hud-vehicle-perk"
                className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-extrabold leading-none transition-all sm:text-[10px]"
                style={{
                  borderColor: hud.vehiclePerkFlashing
                    ? hud.vehiclePerkAccent
                    : `${hud.vehiclePerkAccent}50`,
                  backgroundColor: hud.vehiclePerkFlashing
                    ? `${hud.vehiclePerkAccent}38`
                    : 'rgba(8, 13, 22, 0.48)',
                  boxShadow: hud.vehiclePerkFlashing
                    ? `0 0 12px ${hud.vehiclePerkAccent}88`
                    : 'none',
                }}
              >
                <span className="text-slate-100">★ {hud.vehiclePerkName}</span>
                {hud.vehiclePerkCharges !== null && (
                  <span
                    className="font-mono-num font-black"
                    style={{
                      color: hud.vehiclePerkCharges > 0 ? hud.vehiclePerkAccent : '#94A3B8',
                    }}
                  >
                    {hud.vehiclePerkCharges > 0 ? `×${hud.vehiclePerkCharges}` : '0'}
                  </span>
                )}
              </div>

              {hud.rivalDeltaMeters !== null && (
                <div
                  dir="rtl"
                  data-testid="hud-rival-badge"
                  className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-black sm:text-[10px] ${
                    hud.rivalDeltaMeters >= 0
                      ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                      : 'border-rose-400/55 bg-rose-500/22 text-rose-200'
                  }`}
                >
                  <span>المنافس</span>
                  <span className="font-mono-num" dir="ltr">
                    {hud.rivalDeltaMeters >= 0 ? `+${hud.rivalDeltaMeters}m` : `${hud.rivalDeltaMeters}m`}
                  </span>
                </div>
              )}

              {hud.comboMultiplier >= 2 && (
                <div
                  dir="rtl"
                  data-testid="hud-combo-badge"
                  className="flex items-center gap-1.5 rounded-full border border-amber-300/75 bg-gradient-to-l from-amber-500/35 to-rose-500/30 px-2.5 py-0.5 text-[10px] font-black text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.4)]"
                >
                  <span className="font-mono-num text-xs text-white" dir="ltr">
                    ×{hud.comboMultiplier}
                  </span>
                  <span>كومبو</span>
                  <div className="h-1 w-9 overflow-hidden rounded-full bg-slate-900/90">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-300 to-rose-400"
                      style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {hud.hazardAlert && (
                <div
                  dir="rtl"
                  data-testid="hud-hazard-alert"
                  className="animate-pulse rounded-full border border-rose-400/80 bg-rose-600/35 px-2.5 py-0.5 text-[10px] font-black text-amber-100 shadow-[0_0_14px_rgba(244,63,94,0.5)]"
                >
                  ⚠ {hud.hazardAlert}
                </div>
              )}

              {hud.hasGhost && (
                <span
                  dir="rtl"
                  className="rounded-full border border-sky-400/50 bg-sky-500/18 px-2 py-0.5 text-[9px] font-black text-sky-200"
                >
                  شبح نشط
                </span>
              )}

              {hud.shieldActive && (
                <span
                  dir="rtl"
                  className="rounded-full border border-cyan-400/60 bg-cyan-500/25 px-2 py-0.5 text-[9px] font-black text-cyan-100"
                >
                  درع الحماية
                </span>
              )}
            </div>
          </div>

          {/* Top-Center Transient Stunt / Air-Time Popup */}
          <div className="flex flex-col items-center gap-1 pt-0.5">
            {hud.stuntBanner && (
              <div
                key={hud.stuntBanner.id}
                dir="rtl"
                className="hud-glass rounded-xl border border-amber-400/55 px-3 py-1 text-center shadow-lg"
              >
                <div className="font-display text-sm font-black leading-tight text-amber-300 sm:text-lg lg:text-xl">
                  {hud.stuntBanner.label}
                </div>
                <div className="text-[10px] font-bold text-emerald-300 tabular-nums sm:text-xs">
                  {hud.stuntBanner.bonus}
                </div>
              </div>
            )}
            {hud.airTime >= 0.7 && (
              <div
                dir="rtl"
                className="font-display text-xs font-extrabold text-sky-200 hud-text-shadow tabular-nums sm:text-base lg:text-lg"
              >
                في الهواء {hud.airTime.toFixed(1)}s
              </div>
            )}
          </div>

          {/* Top-Right Compact Translucent Utility Buttons (Instant multi-touch response on Android APK) */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Camera View Toggle */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="camera-toggle-btn"
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.dataset.touchHandledAt = String(Date.now());
                  e.currentTarget.blur();
                  onToggleCameraMode();
                }
              }}
              onClick={(e) => {
                const handledAt = Number(e.currentTarget.dataset.touchHandledAt || '0');
                if (Date.now() - handledAt < 450) return;
                e.currentTarget.blur();
                onToggleCameraMode();
              }}
              aria-label={
                cameraMode === 'cockpit'
                  ? 'التبديل إلى الكاميرا الجانبية'
                  : 'التبديل إلى منظور السائق الداخلي'
              }
              title={cameraMode === 'cockpit' ? 'الكاميرا الجانبية [C]' : 'منظور السائق [C]'}
              className={`hud-glass flex h-8 items-center justify-center gap-1 rounded-xl border px-2 transition-all active:scale-95 sm:h-9 sm:px-2.5 lg:h-10 lg:px-3 ${
                cameraMode === 'cockpit'
                  ? 'border-amber-400/80 bg-amber-500/25 text-amber-200'
                  : 'border-white/16 text-slate-100 hover:border-amber-400/70 hover:text-amber-300'
              }`}
            >
              {cameraMode === 'cockpit' ? (
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="8.5" />
                  <circle cx="12" cy="12" r="2.2" />
                  <path strokeLinecap="round" d="M4.2 10.5h5.6M14.2 10.5h5.6M12 14.2v6.1" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M23 7l-7 5 7 5V7z" />
                  <rect x="2" y="6" width="14" height="12" rx="2.5" />
                </svg>
              )}
              <span dir="rtl" className="text-[10px] font-extrabold sm:text-[11px]">
                {cameraMode === 'cockpit' ? 'داخلي' : 'جانبي'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.dataset.touchHandledAt = String(Date.now());
                  e.currentTarget.blur();
                  onToggleMute();
                }
              }}
              onClick={(e) => {
                const handledAt = Number(e.currentTarget.dataset.touchHandledAt || '0');
                if (Date.now() - handledAt < 450) return;
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              title={muted ? 'تشغيل الصوت [M]' : 'كتم الصوت [M]'}
              className="hud-glass flex h-8 w-8 items-center justify-center rounded-xl border border-white/16 text-slate-100 transition-all hover:border-amber-400/70 hover:text-amber-300 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
            >
              {muted ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-red-400 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M23 9l-6 6M17 9l6 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.dataset.touchHandledAt = String(Date.now());
                  e.currentTarget.blur();
                  onRestart();
                }
              }}
              onClick={(e) => {
                const handledAt = Number(e.currentTarget.dataset.touchHandledAt || '0');
                if (Date.now() - handledAt < 450) return;
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="إعادة السباق"
              title="إعادة السباق [R]"
              className="hud-glass flex h-8 w-8 items-center justify-center rounded-xl border border-white/16 text-slate-100 transition-all hover:border-amber-400/70 hover:text-amber-300 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v5h5" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.dataset.touchHandledAt = String(Date.now());
                  e.currentTarget.blur();
                  onPause();
                }
              }}
              onClick={(e) => {
                const handledAt = Number(e.currentTarget.dataset.touchHandledAt || '0');
                if (Date.now() - handledAt < 450) return;
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="إيقاف مؤقت"
              title="إيقاف مؤقت [P]"
              className="hud-glass flex h-8 w-8 items-center justify-center rounded-xl border border-white/16 text-slate-100 transition-all hover:border-amber-400/70 hover:text-amber-300 active:scale-95 sm:h-9 sm:w-9 lg:h-10 lg:w-10"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current sm:h-4.5 sm:w-4.5" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16" rx="1.2" />
                <rect x="14" y="4" width="4" height="16" rx="1.2" />
              </svg>
            </button>
          </div>
        </div>

        {/* BOTTOM PERIMETER: Ergonomic Translucent Brake (left) · Slim Floating Speedometer (center) · Nitro + Gas (right) */}
        <div className="flex items-end justify-between gap-2 pb-0.5 sm:gap-3">
          {/* Left Ergonomic BRAKE Pedal */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="brake-pedal-btn"
            aria-label="فرامل وتعديل الميلان للأمام"
            {...bindTouchPedal('brake')}
            className={`pointer-events-auto relative flex ${pedalSizeClass} select-none flex-col items-center justify-between overflow-hidden rounded-2xl border px-2 py-1.5 transition-transform duration-75 sm:px-2.5 sm:py-2 ${
              activeInput.brake
                ? 'translate-y-1 scale-[0.96] border-red-300 bg-gradient-to-b from-red-500/95 via-red-600/95 to-red-800/95 text-white shadow-[0_0_20px_rgba(239,68,68,0.6)]'
                : 'hud-pedal-glass border-white/22 text-slate-100 hover:border-red-400/75'
            }`}
          >
            <span
              className={`absolute inset-x-3 top-0 h-[3px] rounded-b-full ${
                activeInput.brake ? 'bg-red-200' : 'bg-red-500/90'
              }`}
            />
            <span className="font-display pt-0.5 text-sm font-black leading-none sm:text-base lg:text-lg">
              فرامل
            </span>

            <div className="flex w-full flex-col gap-1 px-1 sm:gap-1.5">
              {[0, 1, 2].map((slot) => (
                <span
                  key={slot}
                  className={`h-1.5 w-full rounded-full border-b ${
                    activeInput.brake
                      ? 'border-red-200/60 bg-red-950/55'
                      : 'border-white/15 bg-slate-950/70'
                  }`}
                />
              ))}
            </div>

            <span className="font-mono-num hidden text-[10px] font-bold tracking-wider opacity-75 lg:block">
              A / ←
            </span>
          </button>

          {/* Center Compact Translucent Speedometer */}
          {cameraMode === 'cockpit' ? (
            <span className="sr-only" data-testid="hud-speed">
              {hud.speedKmh} KM/H
            </span>
          ) : (
            <div className="hud-glass flex items-center gap-2 rounded-2xl border border-white/15 px-2.5 py-1 sm:px-3 sm:py-1.5 lg:gap-3 lg:px-4 lg:py-2">
              <div className="relative h-[48px] w-[84px] sm:h-[56px] sm:w-[98px] lg:h-[74px] lg:w-[128px]">
                <svg viewBox="0 0 140 88" className="h-full w-full overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="rpmArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#22C55E" />
                      <stop offset="55%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#EF4444" />
                    </linearGradient>
                  </defs>

                  <path d="M 16 74 A 56 56 0 1 1 124 74" fill="none" stroke="rgba(15,23,42,0.75)" strokeWidth="11" strokeLinecap="round" />
                  <path d="M 109 28 A 56 56 0 0 1 124 74" fill="none" stroke="#EF4444" strokeWidth="11" strokeLinecap="round" opacity="0.4" />
                  <path
                    d="M 16 74 A 56 56 0 1 1 124 74"
                    fill="none"
                    stroke={hud.nitroActive ? '#38BDF8' : 'url(#rpmArcGrad)'}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray="242"
                    strokeDashoffset={Math.round(242 * (1 - rpmClamped))}
                  />

                  {DIAL_TICKS.map((tick) => {
                    const deg = -108 + (tick / (DIAL_TICKS.length - 1)) * 216;
                    const rad = ((deg - 90) * Math.PI) / 180;
                    const isMajor = tick % 2 === 0;
                    const rOuter = 47;
                    const rInner = isMajor ? 39 : 42;
                    return (
                      <line
                        key={tick}
                        x1={70 + Math.cos(rad) * rInner}
                        y1={65 + Math.sin(rad) * rInner}
                        x2={70 + Math.cos(rad) * rOuter}
                        y2={65 + Math.sin(rad) * rOuter}
                        stroke={tick >= 7 ? '#F87171' : isMajor ? '#CBD5E1' : '#64748B'}
                        strokeWidth={isMajor ? '2' : '1.3'}
                        strokeLinecap="round"
                      />
                    );
                  })}

                  <g transform={`translate(70, 65) rotate(${needleDeg})`}>
                    <line x1="0" y1="5" x2="0" y2="-46" stroke={needleGlowColor} strokeWidth="5.2" strokeLinecap="round" opacity="0.42" />
                    <line x1="0" y1="5" x2="0" y2="-46" stroke={needleGlowColor} strokeWidth="3" strokeLinecap="round" />
                    <line x1="0" y1="3" x2="0" y2="-44" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
                    <circle cx="0" cy="0" r="6" fill="#0F172A" stroke={needleGlowColor} strokeWidth="2" />
                    <circle cx="0" cy="0" r="2.2" fill="#F8FAFC" />
                  </g>
                </svg>

                <div className="absolute inset-x-0 -bottom-0.5 flex items-baseline justify-center gap-0.5">
                  <span
                    className={`font-mono-num text-xs font-extrabold leading-none transition-colors sm:text-sm lg:text-lg ${
                      hud.nitroActive || hud.speedKmh >= 140
                        ? 'text-cyan-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                        : hud.speedKmh >= 90
                          ? 'text-amber-300'
                          : 'text-white'
                    }`}
                    data-testid="hud-speed"
                  >
                    {hud.speedKmh}
                  </span>
                  <span className="font-mono-num text-[8px] font-bold uppercase tracking-wider text-slate-300/85 sm:text-[9px] lg:text-[11px]">
                    KM/H
                  </span>
                </div>
              </div>

              {/* Desktop Gadget Status */}
              <div className="hidden min-w-[74px] flex-col gap-1 border-l border-white/12 pl-3 text-right lg:flex">
                <span className="text-[11px] font-extrabold text-slate-300">{gadgetCfg.shortLabel}</span>
                {equippedGadget === 'nitro' ? (
                  <>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90 ring-1 ring-white/10">
                      <div
                        className="h-full rounded-full transition-[width] duration-75"
                        style={{
                          width: `${nitroPct}%`,
                          backgroundColor: hud.nitroActive ? '#7DD3FC' : '#0EA5E9',
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-sky-300">
                      {hud.nitroActive ? 'مفعّل' : 'مسافة'}
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-extrabold" style={{ color: gadgetCfg.accentColor }}>
                    نشط
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Right Side: Compact NITRO Button + Ergonomic GAS Pedal */}
          <div className="pointer-events-none flex items-end justify-end gap-1.5 sm:gap-2">
            {equippedGadget === 'nitro' && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="nitro-pedal-btn"
                aria-label="تشغيل النيترو"
                {...bindTouchPedal('nitro')}
                disabled={hud.nitroCharge < 0.06}
                className={`pointer-events-auto relative flex ${nitroSizeClass} select-none flex-col items-center justify-between overflow-hidden rounded-2xl border px-1.5 py-1.5 transition-transform duration-75 ${
                  activeInput.nitro && hud.nitroCharge > 0.05
                    ? 'translate-y-0.5 scale-95 border-sky-200 bg-gradient-to-b from-sky-400/95 to-sky-600/95 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.75)]'
                    : hud.nitroCharge >= 0.15
                      ? 'hud-glass border-sky-400/65 text-sky-300 hover:border-sky-300'
                      : 'hud-glass border-white/10 text-slate-500 opacity-75'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current sm:h-4.5 sm:w-4.5 lg:h-5 lg:w-5" aria-hidden="true">
                  <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
                </svg>
                <span className="font-display text-[10px] font-black leading-none sm:text-xs">
                  نيترو
                </span>
                <div className="h-1 w-full overflow-hidden rounded-full bg-black/45">
                  <div
                    className="h-full rounded-full transition-[width] duration-75"
                    style={{
                      width: `${nitroPct}%`,
                      backgroundColor: activeInput.nitro ? '#F8FAFC' : '#38BDF8',
                    }}
                  />
                </div>
              </button>
            )}

            {/* Ergonomic GAS Pedal */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="gas-pedal-btn"
              aria-label="بنزين وتعديل الميلان للخلف"
              {...bindTouchPedal('gas')}
              className={`pointer-events-auto relative flex ${pedalSizeClass} select-none flex-col items-center justify-between overflow-hidden rounded-2xl border px-2 py-1.5 transition-transform duration-75 sm:px-2.5 sm:py-2 ${
                activeInput.gas
                  ? 'translate-y-1 scale-[0.96] border-emerald-200 bg-gradient-to-b from-emerald-400/95 via-emerald-500/95 to-emerald-700/95 text-slate-950 shadow-[0_0_20px_rgba(52,211,153,0.6)]'
                  : 'hud-pedal-glass border-white/22 text-slate-100 hover:border-emerald-400/75'
              }`}
            >
              <span
                className={`absolute inset-x-3 top-0 h-[3px] rounded-b-full ${
                  activeInput.gas ? 'bg-emerald-100' : 'bg-emerald-400/90'
                }`}
              />
              <span className="font-display pt-0.5 text-sm font-black leading-none sm:text-base lg:text-lg">
                بنزين
              </span>

              <div className="flex w-full flex-col gap-1 px-1 sm:gap-1.5">
                {[0, 1, 2].map((slot) => (
                  <span
                    key={slot}
                    className={`h-1.5 w-full rounded-full border-b ${
                      activeInput.gas
                        ? 'border-emerald-100/70 bg-emerald-950/45'
                        : 'border-white/15 bg-slate-950/70'
                    }`}
                  />
                ))}
              </div>

              <span className="font-mono-num hidden text-[10px] font-bold tracking-wider opacity-75 lg:block">
                D / →
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }
);

GameHud.displayName = 'GameHud';
