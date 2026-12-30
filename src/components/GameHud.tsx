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

export const GameHud: React.FC<GameHudProps> = ({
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
  const pedalSizeClass = isLargeControls
    ? 'h-[112px] w-[104px] sm:h-[132px] sm:w-[126px] [@media(max-height:500px)]:h-[96px] [@media(max-height:500px)]:w-[100px]'
    : 'h-[96px] w-[92px] sm:h-[116px] sm:w-[112px] [@media(max-height:500px)]:h-[84px] [@media(max-height:500px)]:w-[90px]';
  const nitroSizeClass = isLargeControls
    ? 'h-[76px] w-[76px] sm:h-[84px] sm:w-[86px] [@media(max-height:500px)]:h-[72px] [@media(max-height:500px)]:w-[74px]'
    : 'h-[66px] w-[68px] sm:h-[74px] sm:w-[78px] [@media(max-height:500px)]:h-[64px] [@media(max-height:500px)]:w-[68px]';
  const fuelPct = Math.max(0, Math.min(100, Math.round(hud.fuelRatio * 100)));
  const fuelColor =
    hud.fuelRatio < 0.25 ? '#EF4444' : hud.fuelRatio < 0.5 ? '#F59E0B' : '#22C55E';
  const nitroPct = Math.max(0, Math.min(100, Math.round(hud.nitroCharge * 100)));
  const stagePct =
    hud.stageLength > 0 ? Math.min(100, Math.round((hud.distance / hud.stageLength) * 100)) : 0;

  // Semicircular RPM needle angle (-108 deg to +108 deg)
  const rpmClamped = Math.max(0, Math.min(1, hud.rpm));
  const needleDeg = -108 + rpmClamped * 216;
  const needleGlowColor = hud.nitroActive
    ? '#38BDF8'
    : rpmClamped > 0.78
      ? '#EF4444'
      : '#F59E0B';
  const gadgetCfg = GADGETS[equippedGadget];

  const dialTicks = [0, 1, 2, 3, 4, 5, 6, 7, 8];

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
      className="safe-screen-pad pointer-events-none fixed inset-0 z-20 flex select-none flex-col justify-between p-2.5 sm:p-4 lg:p-5"
    >
      {/* TOP PERIMETER: Left Telemetry + Center Mode/Stunt Popup + Right Utilities */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        {/* Top-Left Telemetry Cluster */}
        <div className="carbon-hud flex min-w-[186px] max-w-[230px] flex-col gap-1.5 rounded-2xl border border-white/18 px-2.5 py-2 sm:min-w-[260px] sm:max-w-[310px] sm:gap-2 sm:px-3.5 sm:py-2.5 [@media(max-height:500px)]:min-w-[205px] [@media(max-height:500px)]:max-w-[250px] [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1.5">
          {/* Fuel Bar with Prominent Red Fuel Can Icon */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border sm:h-10 sm:w-10 ${
                hud.lowFuel
                  ? 'animate-fuel-alert border-red-400/70 bg-red-950/80'
                  : 'border-red-500/35 bg-[#1B1217]/95'
              }`}
            >
              <svg viewBox="0 0 28 28" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
                <path d="M19 8.5L23.2 4.3" stroke="#FACC15" strokeWidth="3" strokeLinecap="round" />
                <circle cx="23.5" cy="4" r="1.4" fill="#FEF08A" />
                <path d="M8 8V5.5h7V8" fill="none" stroke="#DC2626" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="4.5" y="7.5" width="16" height="17" rx="3" fill="#EF4444" stroke="#18181B" strokeWidth="1.6" />
                <rect x="6.3" y="9.4" width="2.4" height="12.6" rx="1.2" fill="#FCA5A5" opacity="0.48" />
                <path d="M8.5 11.5L16.5 20.5M16.5 11.5L8.5 20.5" stroke="#991B1B" strokeWidth="1.8" strokeLinecap="round" />
                <rect x="7" y="14.2" width="11" height="4" rx="1" fill="#FACC15" stroke="#713F12" strokeWidth="0.8" />
              </svg>
            </div>

            <div className="flex-1">
              <div className="mb-1 flex items-center justify-between text-xs font-extrabold leading-none sm:text-[13px]">
                <span className="font-mono-num text-white">{fuelPct}%</span>
                <span
                  dir="rtl"
                  className={hud.lowFuel ? 'animate-fuel-alert text-red-400' : 'text-slate-200'}
                >
                  {hud.outOfFuelCoasting
                    ? 'نفد الوقود'
                    : hud.lowFuel
                      ? 'وقود منخفض!'
                      : 'الوقود'}
                </span>
              </div>
              <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/15 sm:h-4">
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{
                    width: `${fuelPct}%`,
                    backgroundColor: fuelColor,
                    boxShadow: hud.lowFuel
                      ? '0 0 12px rgba(239,68,68,0.85)'
                      : `0 0 10px ${fuelColor}66`,
                  }}
                />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 rounded-t-full bg-white/20" />
                <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-black/35" />
                <div className="pointer-events-none absolute inset-y-0 left-2/4 w-px bg-black/35" />
                <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-black/35" />
              </div>
            </div>
          </div>

          {/* Distance + Coins + Rare Gems Row */}
          <div className="flex items-center justify-between gap-1.5 border-t border-white/12 pt-1.5 sm:gap-2.5 sm:pt-2">
            <div className="flex shrink-0 items-baseline gap-1 whitespace-nowrap sm:gap-1.5">
              <span
                className="font-mono-num text-lg font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[26px] lg:text-[32px] [@media(max-height:500px)]:text-lg"
                data-testid="hud-distance"
              >
                {hud.distance}m
              </span>
              {hud.gameMode === 'stages' && (
                <span className="font-mono-num text-[10px] font-semibold text-slate-400 tabular-nums sm:text-xs">
                  / {hud.stageLength}m
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5">
              {/* Coins Chip */}
              <div className="flex items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-500/10 px-1.5 py-0.5 sm:gap-1.5 sm:px-2.5 sm:py-1">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-5 sm:w-5" aria-hidden="true">
                  <circle cx="12" cy="12" r="10.2" fill="#B45309" stroke="#18181B" strokeWidth="1.5" />
                  <circle cx="12" cy="12" r="7.8" fill="#FACC15" />
                  <circle cx="9.2" cy="9.2" r="2.2" fill="#FEF9C3" opacity="0.85" />
                </svg>
                <span
                  className="font-mono-num text-xs font-extrabold text-amber-300 sm:text-base"
                  data-testid="hud-coins"
                >
                  {hud.totalCoins.toLocaleString()}
                </span>
              </div>

              {/* Rare Gems Chip */}
              <div className="flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/12 px-1.5 py-0.5 sm:px-2 sm:py-1">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-4.5 sm:w-4.5" aria-hidden="true">
                  <polygon points="12,2 21,9.5 12,22 3,9.5" fill="#06B6D4" />
                  <polygon points="12,2 17,9.5 12,22 7,9.5" fill="#67E8F9" opacity="0.9" />
                </svg>
                <span
                  className="font-mono-num text-xs font-extrabold text-cyan-300 sm:text-base"
                  data-testid="hud-gems"
                >
                  {hud.totalGems}
                </span>
              </div>
            </div>
          </div>

          {/* Mode-Specific Footer Row */}
          {hud.gameMode === 'stages' && (
            <div className="flex items-center gap-2 pt-0.5">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-[width] duration-150"
                  style={{ width: `${stagePct}%` }}
                />
              </div>
              <span dir="rtl" className="text-[11px] font-bold text-slate-300">
                {hud.stageName}
              </span>
            </div>
          )}

          {hud.gameMode === 'endless' && (
            <div dir="rtl" className="flex items-center justify-between gap-2 pt-0.5 text-[11px] font-bold">
              <span className="text-sky-300">اللعب المفتوح · {hud.stageName}</span>
              <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-slate-200">
                {WEATHER_LABELS[hud.activeWeather]}
              </span>
            </div>
          )}

          {hud.gameMode === 'time_attack' && (
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1">
              <span
                data-testid="hud-timer"
                className={`font-mono-num rounded-md px-1.5 py-0.5 text-xs font-black tabular-nums sm:text-sm ${
                  hud.lowTime
                    ? 'animate-fuel-alert bg-red-500/25 text-red-300 ring-1 ring-red-400/60'
                    : 'bg-rose-500/18 text-rose-200 ring-1 ring-rose-400/35'
                }`}
              >
                {hud.timeRemaining.toFixed(1)}s
              </span>
              <span dir="rtl" className="text-[11px] font-bold text-cyan-200">
                البوابة بعد <span className="font-mono-num" dir="ltr">{hud.nextCheckpointMeters}m</span>
              </span>
            </div>
          )}

          {/* Active Vehicle Special Ability Chip */}
          <div
            dir="rtl"
            data-testid="hud-vehicle-perk"
            className="flex items-center justify-between gap-2 rounded-lg border px-2 py-0.5 text-[10px] font-extrabold transition-all sm:text-[11px]"
            style={{
              borderColor: hud.vehiclePerkFlashing
                ? hud.vehiclePerkAccent
                : `${hud.vehiclePerkAccent}45`,
              backgroundColor: hud.vehiclePerkFlashing
                ? `${hud.vehiclePerkAccent}30`
                : `${hud.vehiclePerkAccent}14`,
              boxShadow: hud.vehiclePerkFlashing
                ? `0 0 14px ${hud.vehiclePerkAccent}66`
                : 'none',
            }}
          >
            <span className="truncate text-slate-100">★ {hud.vehiclePerkName}</span>
            {hud.vehiclePerkCharges !== null && (
              <span
                className="font-mono-num shrink-0 rounded px-1.5 py-0.2 text-[10px] font-black"
                style={{
                  backgroundColor:
                    hud.vehiclePerkCharges > 0
                      ? `${hud.vehiclePerkAccent}33`
                      : 'rgba(100,116,139,0.28)',
                  color: hud.vehiclePerkCharges > 0 ? hud.vehiclePerkAccent : '#94A3B8',
                }}
              >
                {hud.vehiclePerkCharges > 0 ? `جاهز ×${hud.vehiclePerkCharges}` : 'مستخدم'}
              </span>
            )}
          </div>

          {hud.shieldActive && (
            <div
              dir="rtl"
              className="rounded-lg border border-cyan-400/50 bg-cyan-500/18 px-2 py-0.5 text-center text-[11px] font-extrabold text-cyan-200"
            >
              درع الحماية مفعل
            </div>
          )}
        </div>

        {/* Top-Center Time Attack Clock + Transient Stunt / Air-Time Popup */}
        <div className="flex flex-col items-center gap-1 pt-0.5 sm:gap-1.5 sm:pt-1">
          {hud.gameMode === 'time_attack' && (
            <div
              className={`hidden items-center gap-2 rounded-xl border px-3.5 py-1 shadow-xl sm:flex sm:px-4 sm:py-1.5 ${
                hud.lowTime
                  ? 'animate-fuel-alert border-red-400/80 bg-red-950/90 text-red-200'
                  : 'border-rose-400/45 bg-[#0B1119]/92 text-white'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-rose-400 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <circle cx="12" cy="13" r="8" />
                <path strokeLinecap="round" d="M12 9v4l2.5 2.5M9 2h6" />
              </svg>
              <span className="font-mono-num text-lg font-black tabular-nums sm:text-2xl">
                {hud.timeRemaining.toFixed(1)}s
              </span>
            </div>
          )}

          {hud.stuntBanner && (
            <div
              key={hud.stuntBanner.id}
              dir="rtl"
              className="rounded-xl border border-amber-400/50 bg-[#0C1219]/92 px-3 py-1 text-center shadow-lg sm:px-4 sm:py-1.5"
            >
              <div className="font-display text-base font-black leading-tight text-amber-300 sm:text-2xl">
                {hud.stuntBanner.label}
              </div>
              <div className="text-[11px] font-bold text-emerald-300 tabular-nums sm:text-xs">
                {hud.stuntBanner.bonus}
              </div>
            </div>
          )}
          {hud.airTime >= 0.7 && (
            <div
              dir="rtl"
              className="font-display text-sm font-extrabold text-sky-200 hud-text-shadow tabular-nums sm:text-xl"
            >
              في الهواء {hud.airTime.toFixed(1)}s
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Buttons */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Camera View Toggle: Side 2.5D <-> Cockpit Driver View */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="camera-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCameraMode();
            }}
            aria-label={
              cameraMode === 'cockpit'
                ? 'التبديل إلى الكاميرا الجانبية'
                : 'التبديل إلى منظور السائق الداخلي'
            }
            title={
              cameraMode === 'cockpit'
                ? 'الكاميرا الجانبية [C]'
                : 'منظور السائق [C]'
            }
            className={`carbon-hud btn-racing-metal flex h-9 w-9 items-center justify-center gap-1.5 rounded-xl border transition-all active:scale-95 sm:h-11 sm:w-auto sm:px-3.5 ${
              cameraMode === 'cockpit'
                ? 'border-amber-400/85 bg-amber-500/20 text-amber-200 hover:border-amber-300'
                : 'border-white/20 text-slate-100 hover:border-amber-400/75 hover:text-amber-300'
            }`}
          >
            {cameraMode === 'cockpit' ? (
              <svg
                viewBox="0 0 24 24"
                className="h-4.5 w-4.5 shrink-0 sm:h-5 sm:w-5"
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
                className="h-4.5 w-4.5 shrink-0 sm:h-5 sm:w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M23 7l-7 5 7 5V7z"
                />
                <rect x="2" y="6" width="14" height="12" rx="2.5" />
              </svg>
            )}
            <span dir="rtl" className="hidden text-xs font-extrabold sm:inline">
              {cameraMode === 'cockpit' ? 'داخلي' : 'جانبي'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            title={muted ? 'تشغيل الصوت [M]' : 'كتم الصوت [M]'}
            className="carbon-hud btn-racing-metal flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 text-slate-100 transition-all hover:border-amber-400/75 hover:text-amber-300 active:scale-95 sm:h-11 sm:w-11"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 text-red-400 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M23 9l-6 6M17 9l6 6" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="إعادة السباق"
            title="إعادة السباق [R]"
            className="carbon-hud btn-racing-metal flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 text-slate-100 transition-all hover:border-amber-400/75 hover:text-amber-300 active:scale-95 sm:h-11 sm:w-11"
          >
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="إيقاف مؤقت"
            title="إيقاف مؤقت [P]"
            className="carbon-hud btn-racing-metal flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 text-slate-100 transition-all hover:border-amber-400/75 hover:text-amber-300 active:scale-95 sm:h-11 sm:w-11"
          >
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current sm:h-5 sm:w-5" aria-hidden="true">
              <rect x="6" y="4" width="4" height="16" rx="1.2" />
              <rect x="14" y="4" width="4" height="16" rx="1.2" />
            </svg>
          </button>
        </div>
      </div>

      {/* BOTTOM PERIMETER: Large Metallic Brake (left) · Larger Glowing Speedometer (center) · Nitro + Large Metallic Gas (right) */}
      <div className="flex items-end justify-between gap-2 pb-0.5 sm:gap-4 sm:pb-1">
        {/* Left Rugged Metallic BRAKE Pedal */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="brake-pedal-btn"
          aria-label="فرامل وتعديل الميلان للأمام"
          {...bindTouchPedal('brake')}
          className={`pointer-events-auto relative flex ${pedalSizeClass} select-none flex-col items-center justify-between overflow-hidden rounded-2xl border-2 px-2.5 py-2 shadow-2xl transition-transform duration-75 sm:px-3 sm:py-2.5 ${
            activeInput.brake
              ? 'translate-y-1.5 scale-[0.96] border-red-400 bg-gradient-to-b from-red-500 via-red-600 to-red-800 text-white shadow-[0_0_24px_rgba(239,68,68,0.55)]'
              : 'border-slate-400/45 bg-gradient-to-b from-[#334155]/95 via-[#1E293B]/95 to-[#0F172A]/95 text-slate-100 shadow-[inset_0_2px_0_rgba(255,255,255,0.22),0_10px_22px_rgba(0,0,0,0.55)] hover:border-red-400/75'
          }`}
        >
          <span
            className={`absolute inset-x-3 top-0 h-1 rounded-b-full ${
              activeInput.brake ? 'bg-red-200' : 'bg-red-500/90'
            }`}
          />
          <span className="pointer-events-none absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />
          <span className="pointer-events-none absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />
          <span className="pointer-events-none absolute bottom-2 left-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />
          <span className="pointer-events-none absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />

          <span className="font-display pt-0.5 text-base font-black leading-none sm:text-xl">فرامل</span>

          <div className="flex w-full flex-col gap-1.5 px-1 sm:gap-2">
            {[0, 1, 2, 3].map((slot) => (
              <span
                key={slot}
                className={`h-1.5 w-full rounded-full border-b sm:h-2 ${
                  activeInput.brake
                    ? 'border-red-300/60 bg-red-950/55'
                    : 'border-white/20 bg-slate-950/75'
                }`}
              />
            ))}
          </div>

          <span className="font-mono-num hidden text-xs font-bold tracking-wider opacity-80 lg:block">
            A / ←
          </span>
        </button>

        {/* Center Speedometer: Full Glowing Dial in Side View; Cockpit Dashboard renders speed natively */}
        {cameraMode === 'cockpit' ? (
          <span className="sr-only" data-testid="hud-speed">
            {hud.speedKmh} KM/H
          </span>
        ) : (
        <div className="carbon-hud flex items-center gap-2.5 rounded-2xl border border-white/18 px-2.5 py-1.5 sm:gap-3.5 sm:px-4 sm:py-2 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1.5">
          <div className="relative h-[68px] w-[110px] sm:h-[86px] sm:w-[142px] [@media(max-height:500px)]:h-[64px] [@media(max-height:500px)]:w-[106px]">
            <svg viewBox="0 0 140 88" className="h-full w-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="rpmArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#22C55E" />
                  <stop offset="55%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#EF4444" />
                </linearGradient>
              </defs>

              <path d="M 16 74 A 56 56 0 1 1 124 74" fill="none" stroke="#1E293B" strokeWidth="11" strokeLinecap="round" />
              <path d="M 109 28 A 56 56 0 0 1 124 74" fill="none" stroke="#EF4444" strokeWidth="11" strokeLinecap="round" opacity="0.45" />
              <path
                d="M 16 74 A 56 56 0 1 1 124 74"
                fill="none"
                stroke={hud.nitroActive ? '#38BDF8' : 'url(#rpmArcGrad)'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray="242"
                strokeDashoffset={Math.round(242 * (1 - rpmClamped))}
                opacity="0.24"
              />
              <path
                d="M 16 74 A 56 56 0 1 1 124 74"
                fill="none"
                stroke={hud.nitroActive ? '#38BDF8' : 'url(#rpmArcGrad)'}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray="242"
                strokeDashoffset={Math.round(242 * (1 - rpmClamped))}
              />

              {dialTicks.map((tick) => {
                const deg = -108 + (tick / (dialTicks.length - 1)) * 216;
                const rad = ((deg - 90) * Math.PI) / 180;
                const isMajor = tick % 2 === 0;
                const rOuter = 47;
                const rInner = isMajor ? 39 : 42;
                const x1 = 70 + Math.cos(rad) * rInner;
                const y1 = 65 + Math.sin(rad) * rInner;
                const x2 = 70 + Math.cos(rad) * rOuter;
                const y2 = 65 + Math.sin(rad) * rOuter;
                return (
                  <line
                    key={tick}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={tick >= 7 ? '#F87171' : isMajor ? '#CBD5E1' : '#64748B'}
                    strokeWidth={isMajor ? '2' : '1.3'}
                    strokeLinecap="round"
                  />
                );
              })}

              <g transform={`translate(70, 65) rotate(${needleDeg})`}>
                <line x1="0" y1="6" x2="0" y2="-47" stroke={needleGlowColor} strokeWidth="10" strokeLinecap="round" opacity="0.22" />
                <line x1="0" y1="5" x2="0" y2="-46" stroke={needleGlowColor} strokeWidth="5.8" strokeLinecap="round" opacity="0.45" />
                <line x1="0" y1="5" x2="0" y2="-46" stroke={needleGlowColor} strokeWidth="3.2" strokeLinecap="round" />
                <line x1="0" y1="3" x2="0" y2="-44" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="0" cy="0" r="9.5" fill={needleGlowColor} opacity="0.22" />
                <circle cx="0" cy="0" r="6.5" fill="#0F172A" stroke={needleGlowColor} strokeWidth="2.2" />
                <circle cx="0" cy="0" r="2.4" fill="#F8FAFC" />
              </g>
            </svg>

            {/* Clean Numeric KM/H Readout */}
            <div className="absolute inset-x-0 -bottom-0.5 flex items-baseline justify-center gap-0.5">
              <span
                className="font-mono-num text-sm font-extrabold leading-none text-white sm:text-lg [@media(max-height:500px)]:text-sm"
                data-testid="hud-speed"
              >
                {hud.speedKmh}
              </span>
              <span className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-slate-400 sm:text-[11px]">
                KM/H
              </span>
            </div>
          </div>

          {/* Desktop Gadget Status / Nitro Meter */}
          <div className="hidden min-w-[78px] flex-col gap-1.5 border-l border-white/12 pl-3 text-right lg:flex">
            <span className="text-xs font-extrabold text-slate-300">{gadgetCfg.shortLabel}</span>
            {equippedGadget === 'nitro' ? (
              <>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/10">
                  <div
                    className="h-full rounded-full transition-[width] duration-75"
                    style={{
                      width: `${nitroPct}%`,
                      backgroundColor: hud.nitroActive ? '#7DD3FC' : '#0EA5E9',
                      boxShadow: hud.nitroActive ? '0 0 10px rgba(56,189,248,0.85)' : 'none',
                    }}
                  />
                </div>
                <span className="text-[11px] font-bold text-sky-300">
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

        {/* Right Side: NITRO Button cleanly beside Large Rugged Metallic GAS Pedal (never collides with top bar) */}
        <div className="pointer-events-none relative flex items-end justify-end gap-2 sm:gap-2.5">
          {equippedGadget === 'nitro' && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="nitro-pedal-btn"
              aria-label="تشغيل النيترو"
              {...bindTouchPedal('nitro')}
              disabled={hud.nitroCharge < 0.06}
              className={`pointer-events-auto relative flex ${nitroSizeClass} select-none flex-col items-center justify-between overflow-hidden rounded-2xl border-2 px-1.5 py-1.5 shadow-2xl transition-transform duration-75 sm:px-2 sm:py-2 ${
                activeInput.nitro && hud.nitroCharge > 0.05
                  ? 'translate-y-1 scale-95 border-sky-200 bg-gradient-to-b from-sky-400 to-sky-600 text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.75)]'
                  : hud.nitroCharge >= 0.15
                    ? 'border-sky-400/70 bg-gradient-to-b from-[#102A43]/95 to-[#091726]/95 text-sky-300 shadow-[0_8px_18px_rgba(0,0,0,0.5)] hover:border-sky-300'
                    : 'border-white/12 bg-[#0C1219]/80 text-slate-500'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current sm:h-6 sm:w-6" aria-hidden="true">
                <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
              </svg>
              <span className="font-display text-xs font-black leading-none sm:text-sm">نيترو</span>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/45">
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

          {/* Rugged Metallic GAS Pedal */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="gas-pedal-btn"
            aria-label="بنزين وتعديل الميلان للخلف"
            {...bindTouchPedal('gas')}
            className={`pointer-events-auto relative flex ${pedalSizeClass} select-none flex-col items-center justify-between overflow-hidden rounded-2xl border-2 px-2.5 py-2 shadow-2xl transition-transform duration-75 sm:px-3 sm:py-2.5 ${
              activeInput.gas
                ? 'translate-y-1.5 scale-[0.96] border-emerald-300 bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 text-slate-950 shadow-[0_0_24px_rgba(52,211,153,0.55)]'
                : 'border-slate-400/45 bg-gradient-to-b from-[#334155]/95 via-[#1E293B]/95 to-[#0F172A]/95 text-slate-100 shadow-[inset_0_2px_0_rgba(255,255,255,0.22),0_10px_22px_rgba(0,0,0,0.55)] hover:border-emerald-400/75'
            }`}
          >
            <span
              className={`absolute inset-x-3 top-0 h-1 rounded-b-full ${
                activeInput.gas ? 'bg-emerald-100' : 'bg-emerald-400/90'
              }`}
            />
            <span className="pointer-events-none absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />
            <span className="pointer-events-none absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />
            <span className="pointer-events-none absolute bottom-2 left-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />
            <span className="pointer-events-none absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-slate-950/80 ring-1 ring-white/25" />

            <span className="font-display pt-0.5 text-base font-black leading-none sm:text-xl">بنزين</span>

            <div className="flex w-full flex-col gap-1.5 px-1 sm:gap-2">
              {[0, 1, 2, 3].map((slot) => (
                <span
                  key={slot}
                  className={`h-1.5 w-full rounded-full border-b sm:h-2 ${
                    activeInput.gas
                      ? 'border-emerald-200/70 bg-emerald-950/45'
                      : 'border-white/20 bg-slate-950/75'
                  }`}
                />
              ))}
            </div>

            <span className="font-mono-num hidden text-xs font-bold tracking-wider opacity-80 lg:block">
              D / →
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
