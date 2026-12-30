import React from 'react';

interface StudioModalBackdropProps {
  children: React.ReactNode;
  ariaLabel: string;
  testId?: string;
  zIndexClass?: string;
  accent?: 'amber' | 'sky' | 'emerald';
}

/**
 * High-contrast studio motion-graphics backdrop for menus & modals.
 * Uses GPU compositor-only transform/opacity animations and subtle
 * cover-art atmospheric framing (zero backdrop-filter over live canvas).
 */
export const StudioModalBackdrop: React.FC<StudioModalBackdropProps> = ({
  children,
  ariaLabel,
  testId,
  zIndexClass = 'z-40',
  accent = 'amber',
}) => {
  const beamGradient =
    accent === 'sky'
      ? 'linear-gradient(115deg, transparent 0%, rgba(56,189,248,0.14) 45%, rgba(245,158,11,0.08) 65%, transparent 100%)'
      : accent === 'emerald'
        ? 'linear-gradient(115deg, transparent 0%, rgba(16,185,129,0.13) 45%, rgba(251,191,36,0.09) 65%, transparent 100%)'
        : 'linear-gradient(115deg, transparent 0%, rgba(245,158,11,0.14) 45%, rgba(56,189,248,0.08) 65%, transparent 100%)';

  return (
    <div
      dir="rtl"
      className={`studio-modal-backdrop racing-backdrop-enter safe-screen-pad fixed inset-0 ${zIndexClass} flex items-center justify-center overflow-hidden p-2 sm:p-4 lg:p-6`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-testid={testId}
    >
      {/* Subtle full-bleed official game cover atmosphere */}
      <img
        src="./assets/aistudio/1798387405579_1d49508f.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover object-center opacity-[0.09] saturate-125"
      />

      {/* Ambient sweeping motion-graphics light beam */}
      <div
        className="motion-beam pointer-events-none absolute -top-1/4 left-1/4 h-[150%] w-[46%]"
        style={{ background: beamGradient }}
        aria-hidden="true"
      />

      {/* Diagonal kinetic racing speed streaks */}
      <div
        className="kinetic-streak-1 pointer-events-none absolute top-[18%] left-0 h-[2px] w-[42%] rounded-full bg-gradient-to-r from-transparent via-amber-400/55 to-transparent"
        aria-hidden="true"
      />
      <div
        className="kinetic-streak-2 pointer-events-none absolute bottom-[22%] left-0 h-[1.5px] w-[36%] rounded-full bg-gradient-to-r from-transparent via-sky-400/50 to-transparent"
        aria-hidden="true"
      />

      {/* Subtle corner studio vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 35%, rgba(2, 5, 10, 0.72) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Modal content layer */}
      <div className="relative z-10 flex w-full items-center justify-center">
        {children}
      </div>
    </div>
  );
};
