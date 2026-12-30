import React, { useEffect, useRef, useState } from 'react';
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

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string; hint: string }> = [
  { id: 'high', label: 'عالي', hint: 'أقصى دقة وتفاصيل الطقس والظلال' },
  { id: 'medium', label: 'متوسط', hint: 'توازن مثالي بين السلاسة والجودة' },
  { id: 'low', label: 'منخفض', hint: 'أداء أسرع للأجهزة الضعيفة' },
];

const CONTROL_SIZE_OPTIONS: Array<{ id: ControlSize; label: string }> = [
  { id: 'standard', label: 'قياسي' },
  { id: 'large', label: 'كبير (مريح للإبهام)' },
];

const CAMERA_OPTIONS: Array<{ id: CameraViewMode; label: string }> = [
  { id: 'side', label: 'منظور جانبي 2.5D' },
  { id: 'cockpit', label: 'داخل السيارة (قمرة القيادة)' },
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
  const confirmBoxRef = useRef<HTMLDivElement | null>(null);
  const volumePct = Math.round(settings.sfxVolume * 100);
  const activeQualityMeta =
    QUALITY_OPTIONS.find((q) => q.id === settings.graphicsQuality) ?? QUALITY_OPTIONS[0];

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

  useEffect(() => {
    if (confirmReset && confirmBoxRef.current) {
      confirmBoxRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [confirmReset]);

  return (
    <StudioModalBackdrop
      ariaLabel="إعدادات اللعبة"
      testId="settings-modal"
      zIndexClass="z-50"
      accent="amber"
    >
      <div className="carbon-panel racing-modal-enter relative flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-400/28">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-sky-400"
          aria-hidden="true"
        />
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 border-b border-white/10 bg-[#0A1019]/85 px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="flex items-center gap-2.5">
            <div className="anime-skew flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/50 bg-amber-500/18 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.18)] sm:h-9 sm:w-9">
              <svg
                viewBox="0 0 24 24"
                className="anime-unskew h-4.5 w-4.5 sm:h-5 sm:w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                />
              </svg>
            </div>
            <div>
              <h2 className="font-display text-lg font-black text-white sm:text-2xl">
                الإعدادات
              </h2>
              <p className="text-[11px] text-slate-400 [@media(max-height:460px)]:hidden">
                تخصيص الصوت، الرسومات، وأزرار التحكم — تُحفظ تلقائياً على جهازك
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-settings-btn"
            onClick={onClose}
            aria-label="إغلاق الإعدادات"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 transition-all hover:border-amber-400/50 hover:text-white active:scale-95 sm:h-9 sm:w-9"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4.5 w-4.5 sm:h-5 sm:w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Settings Controls Body — Clean 2-Column Landscape Grid */}
        <div className="modal-scroll grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3.5 sm:grid-cols-2 sm:p-4">
          {/* Audio Group */}
          <section className="carbon-subcard rounded-2xl border border-white/10 p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
                <h3 className="font-display text-lg font-extrabold text-amber-200">
                  الصوت والمؤثرات
                </h3>
              </div>
              <span className="font-mono-num rounded-lg bg-amber-500/15 px-2.5 py-0.5 text-xs font-black text-amber-300">
                {muted ? 'مكتوم' : `${volumePct}%`}
              </span>
            </div>

            {/* Volume Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <label htmlFor="sfx-volume-slider">مستوى صوت المحرك والمؤثرات</label>
                <span className="font-mono-num text-slate-400">{volumePct}%</span>
              </div>
              <input
                id="sfx-volume-slider"
                data-testid="sfx-volume-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                value={volumePct}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  onUpdateSettings({ sfxVolume: v });
                }}
                className="racing-slider w-full cursor-pointer"
                dir="ltr"
              />
            </div>

            {/* Mute Switch */}
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3.5">
              <div>
                <div className="text-sm font-extrabold text-white">كتم الصوت الكامل</div>
                <div className="text-xs text-slate-400">
                  إيقاف جميع أصوات المحرك والمؤثرات فوراً
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={muted}
                data-testid="settings-mute-toggle"
                onClick={onToggleMute}
                className={`relative flex h-8 w-14 shrink-0 items-center rounded-full border p-1 transition-colors active:scale-95 ${
                  muted
                    ? 'border-red-400/75 bg-red-500/30'
                    : 'border-white/15 bg-slate-800'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full shadow-md transition-transform duration-150 ${
                    muted
                      ? '-translate-x-6 bg-red-400'
                      : 'translate-x-0 bg-slate-400'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* Visuals & Camera Group */}
          <section className="carbon-subcard rounded-2xl border border-white/10 p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-sky-400" aria-hidden="true" />
              <h3 className="font-display text-lg font-extrabold text-sky-200">
                الرسومات والكاميرا
              </h3>
            </div>

            {/* Graphics Quality */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-white">جودة الرسومات</span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {activeQualityMeta.hint}
                </span>
              </div>
              <div
                className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#080D14] p-1"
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
                      className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-black transition-all active:scale-95 sm:text-sm ${
                        active
                          ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow-md'
                          : 'text-slate-300 hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Screen Shake Toggle */}
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3.5">
              <div>
                <div className="text-sm font-extrabold text-white">اهتزاز الشاشة</div>
                <div className="text-xs text-slate-400">
                  تأثير ارتجاج الكاميرا عند الهبوط القوي والانطلاق بالنيترو
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.screenShake}
                data-testid="settings-shake-toggle"
                onClick={() => onUpdateSettings({ screenShake: !settings.screenShake })}
                className={`relative flex h-8 w-14 shrink-0 items-center rounded-full border p-1 transition-colors active:scale-95 ${
                  settings.screenShake
                    ? 'border-sky-400/70 bg-sky-500/30'
                    : 'border-white/15 bg-slate-800'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full shadow-md transition-transform duration-150 ${
                    settings.screenShake
                      ? '-translate-x-6 bg-sky-400'
                      : 'translate-x-0 bg-slate-400'
                  }`}
                />
              </button>
            </div>

            {/* Default Camera View */}
            <div className="mt-4 border-t border-white/10 pt-3.5">
              <div className="mb-2 text-sm font-extrabold text-white">زاوية الكاميرا الافتراضية</div>
              <div
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#080D14] p-1"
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
                      className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all active:scale-95 sm:text-sm ${
                        active
                          ? 'border border-sky-300/60 bg-sky-500/25 text-sky-200 shadow-md'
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

          {/* Controls Group */}
          <section className="carbon-subcard rounded-2xl border border-white/10 p-3.5 sm:col-span-2">
            <div className="mb-2 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              <h3 className="font-display text-base font-extrabold text-emerald-200 sm:text-lg">
                حجم أزرار التحكم (الدواسات)
              </h3>
            </div>
            <div
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#080D14] p-1"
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
                    className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all active:scale-95 sm:min-h-[40px] sm:text-sm ${
                      active
                        ? 'bg-emerald-500 text-slate-950 shadow-md'
                        : 'text-slate-300 hover:bg-white/6 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Unity Ads Live Diagnostic Card (Visible in Test Mode only) */}
          {UNITY_ADS_CONFIG.testMode && adStatus && (
            <section className="carbon-subcard rounded-2xl border border-amber-400/30 p-3.5 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        adStatus.initialized ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-sm font-extrabold text-amber-200 sm:text-base">
                      حالة الإعلانات (وضع الاختبار)
                    </h3>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-bold text-slate-300">
                    <span>
                      البيئة: {adStatus.isNative ? 'أندرويد أصلي' : 'ويب (معاينة)'}
                    </span>
                    <span>
                      الحالة: {adStatus.initialized ? 'مفعّل ✓' : 'غير مهيّأ بعد'}
                    </span>
                    <span className="font-mono-num text-amber-300" dir="ltr">
                      ID: {adStatus.gameId}
                      {adStatus.version ? ` · SDK ${adStatus.version}` : ''}
                    </span>
                  </div>
                  {adStatus.lastError && (
                    <div
                      dir="ltr"
                      className="mt-1.5 rounded-lg border border-red-400/35 bg-red-950/40 px-2.5 py-1 font-mono-num text-[10px] font-bold text-red-200"
                    >
                      {adStatus.lastError}
                    </div>
                  )}
                </div>

                {onTestRewardedAd && (
                  <button
                    type="button"
                    data-testid="settings-test-ad-btn"
                    disabled={adBusy}
                    onClick={onTestRewardedAd}
                    className="min-h-[34px] shrink-0 rounded-xl border border-amber-400/55 bg-amber-500/18 px-3.5 py-1.5 text-xs font-black text-amber-200 transition-all hover:bg-amber-500/28 active:scale-95 disabled:opacity-50"
                  >
                    {adBusy ? 'جاري التحميل...' : 'اختبار إعلان الآن'}
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Danger Zone: Reset Progress with Inline Arabic Confirmation */}
          <section className="rounded-2xl border border-red-500/25 bg-red-950/20 p-3.5 sm:col-span-2">
            {!confirmReset ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <div className="text-sm font-extrabold text-red-200">إعادة ضبط التقدم</div>
                  <div className="text-xs text-red-300/75">
                    مسح العملات والجواهر والمركبات والترقيات والبدء من جديد
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="reset-progress-trigger"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[36px] rounded-xl border border-red-400/45 bg-red-500/18 px-3.5 py-1.5 text-xs font-black text-red-200 transition-all hover:bg-red-500/30 active:scale-95 sm:min-h-[40px] sm:text-sm"
                >
                  إعادة ضبط التقدم
                </button>
              </div>
            ) : (
              <div
                ref={confirmBoxRef}
                data-testid="reset-confirm-box"
                className="space-y-2.5 rounded-xl border border-red-400/50 bg-[#1B0D12] p-3"
              >
                <div className="text-sm font-black text-red-200">
                  هل أنت متأكد من مسح جميع بيانات اللعب؟
                </div>
                <p className="text-xs leading-relaxed text-red-200/80">
                  سيتم تصفير جميع العملات، الجواهر، المركبات، الترقيات، والمراحل المفتوحة ولا يمكن التراجع عن هذه الخطوة.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="confirm-reset-btn"
                    onClick={() => {
                      onResetProgress();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="min-h-[36px] flex-1 rounded-xl bg-red-500 px-3.5 py-1.5 text-xs font-black text-white shadow-lg transition-all hover:bg-red-400 active:scale-95 sm:text-sm"
                  >
                    نعم، امسح التقدم
                  </button>
                  <button
                    type="button"
                    data-testid="cancel-reset-btn"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[36px] flex-1 rounded-xl border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-extrabold text-slate-200 transition-all hover:bg-white/15 active:scale-95 sm:text-sm"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end border-t border-white/10 bg-[#090F17] px-4 py-2 sm:px-5 sm:py-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-racing-primary min-h-[36px] rounded-xl px-6 py-1.5 font-display text-sm font-black text-slate-950 transition-all active:scale-95 sm:min-h-[42px] sm:text-base"
          >
            حفظ وإغلاق
          </button>
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
