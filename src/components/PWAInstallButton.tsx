import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const isNativeCapacitor =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

  if (isInstalled || isNativeCapacitor) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => {
          void install();
        }}
        aria-label="تثبيت اللعبة"
        title="تثبيت اللعبة على الجهاز"
        className="hud-glass flex h-8 items-center gap-1 rounded-xl border border-emerald-400/45 px-2 text-emerald-300 transition-all hover:border-emerald-300 hover:text-emerald-200 active:scale-95 sm:h-9 sm:px-2.5 lg:h-10"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 10l5 5 5-5M12 15V3"
          />
        </svg>
        <span className="hidden text-[11px] font-extrabold text-white md:inline">تثبيت</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-testid="pwa-ios-install-btn"
          onClick={() => setShowIOSGuide(true)}
          aria-label="تثبيت اللعبة على آيفون"
          title="تثبيت اللعبة على الشاشة الرئيسية"
          className="hud-glass flex h-8 items-center gap-1 rounded-xl border border-sky-400/40 px-2 text-sky-300 transition-all hover:border-sky-300 hover:text-sky-200 active:scale-95 sm:h-9 sm:px-2.5 lg:h-10"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 10l5 5 5-5M12 15V3"
            />
          </svg>
          <span className="hidden text-[11px] font-extrabold text-white md:inline">تثبيت</span>
        </button>

        {showIOSGuide && (
          <div
            dir="rtl"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="طريقة تثبيت اللعبة"
          >
            <div className="carbon-hud w-full max-w-sm rounded-2xl border border-amber-400/35 p-5 text-right shadow-2xl">
              <h3 className="text-lg font-black text-amber-300">تثبيت قمة السرعة على جهازك</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط متصفح Safari.
                <br />
                2. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-amber-400 py-2.5 text-sm font-black text-slate-950 transition-transform active:scale-95"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
