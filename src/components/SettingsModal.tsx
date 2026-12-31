import React, { useEffect, useState } from 'react';
import {
  getNativeUnityAdsStatus,
  UNITY_ADS_CONFIG,
  type UnityAdsStatusSnapshot,
} from '../game/ads';
import type { CameraViewMode, ControlSize, GameSettings, GraphicsQuality } from '../game/types';
import { StudioModalBackdrop } from './StudioModalBackdrop';

interface SettingsModalProps {
  settings: GameSettings;
  muted: boolean;
  adBusy?: boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleMute: () => void;
  onTestRewardedAd?: () => void;
  onResetProgress: () => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string }> = [
  { id: 'high', label: 'عالي' },
  { id: 'medium', label: 'متوسط' },
  { id: 'low', label: 'منخفض' },
];

const CONTROL_SIZE_OPTIONS: Array<{ id: ControlSize; label: string }> = [
  { id: 'standard', label: 'قياسي' },
  { id: 'large', label: 'كبير' },
];

const CAMERA_OPTIONS: Array<{ id: CameraViewMode; label: string }> = [
  { id: 'side', label: 'جانبية 2.5D' },
  { id: 'cockpit', label: 'قمرة القيادة' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  muted,
  adBusy = false,
  onUpdateSettings,
  onToggleMute,
  onTestRewardedAd,
  onResetProgress,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [adStatus, setAdStatus] = useState<UnityAdsStatusSnapshot | null>(null);
  const sfxPct = Math.round(settings.sfxVolume * 100);
  const musicPct = Math.round(settings.musicVolume * 100);

  useEffect(() => {
    if (!UNITY_ADS_CONFIG.testMode) return;
    let active = true;
    void getNativeUnityAdsStatus().then((snap) => {
      if (active) setAdStatus(snap);
    });
    return () => {
      active = false;
    };
  }, [adBusy]);

  return (
    <StudioModalBackdrop
      ariaLabel="إعدادات اللعبة"
      testId="settings-modal"
      zIndexClass="z-50"
      accent="amber"
    >
      <div className="carbon-panel racing-modal-enter relative flex max-h-[92dvh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-amber-400/35 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-sky-400"
          aria-hidden="true"
        />

        {/* Slim Game Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#090F18]/92 px-3.5 py-2">
          <div className="flex items-center gap-2">
            <span className="anime-skew inline-flex items-center rounded-md border border-amber-400/55 bg-amber-500/18 px-2.5 py-0.5 font-display text-sm font-black text-white sm:text-base">
              <span className="anime-unskew block">إعدادات السباق</span>
            </span>
            <span className="hidden rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-400 sm:inline">
              حفظ تلقائي
            </span>
          </div>

          <button
            type="button"
            data-testid="close-settings-btn"
            onClick={onClose}
            aria-label="إغلاق الإعدادات"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/6 text-slate-200 transition-all hover:border-amber-400/60 hover:text-white active:scale-95"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Compact 2-Card Cockpit Console Body — fits 640x360 cleanly */}
        <div className="modal-scroll grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto p-3 sm:grid-cols-2">
          {/* Card 1: Audio & Tactile Haptics */}
          <section className="carbon-subcard flex flex-col justify-between gap-2.5 rounded-xl border border-amber-400/20 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                الصوت والاهتزاز
              </span>
              <span className="font-mono-num rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                {muted ? 'مكتوم' : 'مفعّل'}
              </span>
            </div>

            {/* Dual Independent Sliders: Music + Engine/SFX */}
            <div className="space-y-2">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-slate-200">
                  <label htmlFor="music-volume-slider">موسيقى السباق</label>
                  <span className="font-mono-num text-cyan-300">{musicPct}%</span>
                </div>
                <input
                  id="music-volume-slider"
                  data-testid="music-volume-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={musicPct}
                  onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) / 100 })}
                  className="racing-slider w-full cursor-pointer"
                  dir="ltr"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-slate-200">
                  <label htmlFor="sfx-volume-slider">المحرك والمؤثرات</label>
                  <span className="font-mono-num text-amber-300">{sfxPct}%</span>
                </div>
                <input
                  id="sfx-volume-slider"
                  data-testid="sfx-volume-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={sfxPct}
                  onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) / 100 })}
                  className="racing-slider w-full cursor-pointer"
                  dir="ltr"
                />
              </div>
            </div>

            {/* 3 Quick Toggle Chips */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={settings.hapticsEnabled}
                data-testid="settings-haptics-toggle"
                onClick={() => onUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled })}
                className={`flex flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-[10px] font-black transition-all active:scale-95 ${
                  settings.hapticsEnabled
                    ? 'border-emerald-400/65 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-[#080D14] text-slate-400'
                }`}
              >
                <span>اهتزاز اللمس</span>
                <span className="mt-0.5 text-[9px] opacity-85">
                  {settings.hapticsEnabled ? 'مفعّل' : 'متوقف'}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={settings.screenShake}
                data-testid="settings-shake-toggle"
                onClick={() => onUpdateSettings({ screenShake: !settings.screenShake })}
                className={`flex flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-[10px] font-black transition-all active:scale-95 ${
                  settings.screenShake
                    ? 'border-sky-400/65 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-[#080D14] text-slate-400'
                }`}
              >
                <span>اهتزاز الكاميرا</span>
                <span className="mt-0.5 text-[9px] opacity-85">
                  {settings.screenShake ? 'مفعّل' : 'متوقف'}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={muted}
                data-testid="settings-mute-toggle"
                onClick={onToggleMute}
                className={`flex flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-[10px] font-black transition-all active:scale-95 ${
                  muted
                    ? 'border-rose-400/70 bg-rose-500/25 text-rose-200'
                    : 'border-white/10 bg-[#080D14] text-slate-300'
                }`}
              >
                <span>كتم الكل</span>
                <span className="mt-0.5 text-[9px] opacity-85">{muted ? 'مكتوم' : 'صوت نشط'}</span>
              </button>
            </div>
          </section>

          {/* Card 2: Graphics, Camera & Pedals */}
          <section className="carbon-subcard flex flex-col justify-between gap-2.5 rounded-xl border border-sky-400/20 p-3">
            <div className="flex items-center gap-1.5 text-xs font-black text-sky-300">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              الرسومات والتحكم
            </div>

            {/* Graphics Quality */}
            <div>
              <div className="mb-1 text-[11px] font-extrabold text-slate-200">جودة الرسومات</div>
              <div
                className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#080D14] p-0.5"
                role="radiogroup"
                aria-label="جودة الرسومات"
              >
                {QUALITY_OPTIONS.map((opt) => {
                  const active = settings.graphicsQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`quality-opt-${opt.id}`}
                      onClick={() => onUpdateSettings({ graphicsQuality: opt.id })}
                      className={`min-h-[28px] rounded-md px-2 py-1 text-[11px] font-black transition-all active:scale-95 ${
                        active
                          ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow'
                          : 'text-slate-300 hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Default Camera View */}
            <div>
              <div className="mb-1 text-[11px] font-extrabold text-slate-200">الكاميرا الافتراضية</div>
              <div
                className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#080D14] p-0.5"
                role="radiogroup"
                aria-label="زاوية الكاميرا الافتراضية"
              >
                {CAMERA_OPTIONS.map((opt) => {
                  const active = settings.defaultCamera === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`camera-default-${opt.id}`}
                      onClick={() => onUpdateSettings({ defaultCamera: opt.id })}
                      className={`min-h-[28px] rounded-md px-2 py-1 text-[11px] font-black transition-all active:scale-95 ${
                        active
                          ? 'bg-sky-400 text-slate-950 shadow'
                          : 'text-slate-300 hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pedals Size */}
            <div>
              <div className="mb-1 text-[11px] font-extrabold text-slate-200">حجم الدواسات</div>
              <div
                className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#080D14] p-0.5"
                role="radiogroup"
                aria-label="حجم أزرار التحكم"
              >
                {CONTROL_SIZE_OPTIONS.map((opt) => {
                  const active = settings.controlSize === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`control-size-${opt.id}`}
                      onClick={() => onUpdateSettings({ controlSize: opt.id })}
                      className={`min-h-[28px] rounded-md px-2 py-1 text-[11px] font-black transition-all active:scale-95 ${
                        active
                          ? 'bg-emerald-400 text-slate-950 shadow'
                          : 'text-slate-300 hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Slim Compact Footer Strip: Test Ads + Inline Reset + Save */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#080E16] px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {UNITY_ADS_CONFIG.testMode && adStatus && onTestRewardedAd && (
              <button
                type="button"
                data-testid="settings-test-ad-btn"
                disabled={adBusy}
                onClick={onTestRewardedAd}
                className="min-h-[30px] rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[10px] font-black text-amber-200 transition-all hover:bg-amber-500/25 active:scale-95 disabled:opacity-50"
              >
                {adBusy ? 'تحميل...' : `اختبار إعلان (${adStatus.initialized ? 'جاهز' : 'اختبار'})`}
              </button>
            )}

            <a
              href="./privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[30px] items-center rounded-lg border border-sky-400/35 bg-sky-500/12 px-2.5 py-1 text-[10px] font-black text-sky-200 transition-all hover:bg-sky-500/25 active:scale-95"
            >
              سياسة الخصوصية
            </a>

            {!confirmReset ? (
              <button
                type="button"
                data-testid="reset-progress-trigger"
                onClick={() => setConfirmReset(true)}
                className="min-h-[30px] rounded-lg border border-rose-400/35 bg-rose-500/12 px-2.5 py-1 text-[10px] font-black text-rose-200 transition-all hover:bg-rose-500/25 active:scale-95"
              >
                إعادة ضبط التقدم
              </button>
            ) : (
              <div data-testid="reset-confirm-box" className="flex items-center gap-1.5">
                <span className="text-[10px] font-black text-rose-200">مسح الكل؟</span>
                <button
                  type="button"
                  data-testid="confirm-reset-btn"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="min-h-[28px] rounded-md bg-rose-500 px-2.5 py-0.5 text-[10px] font-black text-white active:scale-95"
                >
                  نعم، امسح
                </button>
                <button
                  type="button"
                  data-testid="cancel-reset-btn"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[28px] rounded-md border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] font-bold text-slate-200 active:scale-95"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn-racing-primary min-h-[32px] rounded-lg px-5 py-1 font-display text-xs font-black text-slate-950 transition-all active:scale-95 sm:text-sm"
          >
            حفظ وإغلاق
          </button>
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
