import React, { useEffect, useRef, useState } from 'react';
import {
  computeEffectiveStats,
  computeVehicleRatings,
  VEHICLES,
} from '../game/progression';
import {
  GEMS_PACK_ORDER,
  STORE_PRODUCTS,
  type PurchaseCategory,
  type PurchaseProductId,
} from '../game/purchases';
import { renderVehiclePreviewCanvas } from '../game/renderer';
import type { SaveData, VehicleId } from '../game/types';
import { StudioModalBackdrop } from './StudioModalBackdrop';

export type ShopTab = PurchaseCategory;

interface ShopModalProps {
  save: SaveData;
  initialTab?: ShopTab;
  purchasingId: PurchaseProductId | null;
  restoring?: boolean;
  onPurchaseProduct: (productId: PurchaseProductId) => void;
  onUnlockGemVehicle: (vehicleId: VehicleId) => void;
  onSelectVehicle: (vehicleId: VehicleId) => void;
  onRestorePurchases: () => void;
  onDriveNow: () => void;
  onClose: () => void;
}

const GemPackArt: React.FC<{ tier: 'small' | 'medium' | 'large' }> = ({ tier }) => {
  if (tier === 'small') {
    return (
      <svg viewBox="0 0 96 76" className="h-16 w-20 drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]" aria-hidden="true">
        <polygon points="48,8 72,30 48,68 24,30" fill="#06B6D4" stroke="#083344" strokeWidth="2.4" />
        <polygon points="48,8 62,30 48,68 34,30" fill="#67E8F9" opacity="0.9" />
        <polygon points="48,14 57,30 48,38 39,30" fill="#ECFEFF" opacity="0.95" />
      </svg>
    );
  }
  if (tier === 'medium') {
    return (
      <svg viewBox="0 0 112 76" className="h-16 w-24 drop-shadow-[0_0_20px_rgba(251,191,36,0.42)]" aria-hidden="true">
        {/* Left & right side gems */}
        <polygon points="28,24 44,40 28,66 12,40" fill="#0891B2" stroke="#083344" strokeWidth="2" />
        <polygon points="28,24 36,40 28,66 20,40" fill="#38BDF8" opacity="0.88" />
        <polygon points="84,24 100,40 84,66 68,40" fill="#0891B2" stroke="#083344" strokeWidth="2" />
        <polygon points="84,24 92,40 84,66 76,40" fill="#38BDF8" opacity="0.88" />
        {/* Center hero gem */}
        <polygon points="56,6 82,30 56,70 30,30" fill="#06B6D4" stroke="#083344" strokeWidth="2.5" />
        <polygon points="56,6 70,30 56,70 42,30" fill="#67E8F9" opacity="0.92" />
        <polygon points="56,12 65,30 56,40 47,30" fill="#ECFEFF" opacity="0.96" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 128 76" className="h-16 w-28 drop-shadow-[0_0_22px_rgba(16,185,129,0.5)]" aria-hidden="true">
      {/* Golden base glow tray */}
      <ellipse cx="64" cy="64" rx="48" ry="8" fill="#F59E0B" opacity="0.28" />
      {/* Back gems */}
      <polygon points="22,26 36,42 22,64 8,42" fill="#0E7490" stroke="#083344" strokeWidth="1.8" />
      <polygon points="106,26 120,42 106,64 92,42" fill="#0E7490" stroke="#083344" strokeWidth="1.8" />
      {/* Mid gems */}
      <polygon points="42,16 58,36 42,66 26,36" fill="#0891B2" stroke="#083344" strokeWidth="2" />
      <polygon points="42,16 50,36 42,66 34,36" fill="#67E8F9" opacity="0.85" />
      <polygon points="86,16 102,36 86,66 70,36" fill="#0891B2" stroke="#083344" strokeWidth="2" />
      <polygon points="86,16 94,36 86,66 78,36" fill="#67E8F9" opacity="0.85" />
      {/* Center crown diamond */}
      <polygon points="64,4 90,28 64,70 38,28" fill="#22D3EE" stroke="#083344" strokeWidth="2.5" />
      <polygon points="64,4 78,28 64,70 50,28" fill="#A5F3FC" opacity="0.92" />
      <polygon points="64,10 73,28 64,39 55,28" fill="#FFFFFF" opacity="0.96" />
    </svg>
  );
};

const ProVehicleCanvas: React.FC<{ vehicleId: VehicleId }> = ({ vehicleId }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      renderVehiclePreviewCanvas(ref.current, vehicleId, 'nitro');
    }
  }, [vehicleId]);

  return (
    <canvas
      ref={ref}
      className="h-28 w-full sm:h-32"
      aria-label={VEHICLES[vehicleId].name}
    />
  );
};

export const ShopModal: React.FC<ShopModalProps> = ({
  save,
  initialTab = 'gems',
  purchasingId,
  restoring = false,
  onPurchaseProduct,
  onUnlockGemVehicle,
  onSelectVehicle,
  onRestorePurchases,
  onDriveNow,
  onClose,
}) => {
  const [tab, setTab] = useState<ShopTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const busy = purchasingId !== null || restoring;
  const desertBeastOwned = save.unlockedVehicles.includes('desert_beast');
  const peakRocketOwned = save.unlockedVehicles.includes('peak_rocket');
  const removeAdsOwned = save.removeAdsOwned;

  const desertBeastCfg = VEHICLES.desert_beast;
  const peakRocketCfg = VEHICLES.peak_rocket;

  // Show Pro-level performance ratings for the showroom showcase
  const desertBeastStats = computeEffectiveStats(
    'desert_beast',
    desertBeastOwned
      ? save.upgrades.desert_beast
      : { engine: 8, suspension: 8, tires: 8, fuel: 8, awd: 8 },
    'nitro',
    save.gadgetLevels
  );
  const peakRocketStats = computeEffectiveStats(
    'peak_rocket',
    peakRocketOwned
      ? save.upgrades.peak_rocket
      : { engine: 6, suspension: 6, tires: 6, fuel: 6, awd: 6 },
    'nitro',
    save.gadgetLevels
  );

  const beastRatings = computeVehicleRatings(desertBeastStats);
  const rocketRatings = computeVehicleRatings(peakRocketStats);

  return (
    <StudioModalBackdrop ariaLabel="متجر قمة السرعة" testId="shop-modal" accent="amber">
      <div className="carbon-panel racing-modal-enter relative flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/30">
        {/* Top metallic gold-to-cyan hairline accent */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-cyan-400"
          aria-hidden="true"
        />

        {/* Header Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#0A1019]/85 px-3 py-2 sm:gap-2.5 sm:px-5 sm:py-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            <h2 className="anime-skew rounded-lg border border-amber-400/55 bg-amber-500/18 px-2.5 py-0.5 font-display text-base font-black text-white sm:text-xl lg:text-2xl">
              <span className="anime-unskew block">المتجر</span>
            </h2>
            <div className="flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-xs font-black text-amber-300 sm:gap-1.5 sm:px-3 sm:py-1 sm:text-sm">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="#D97706" />
                <circle cx="12" cy="12" r="7.5" fill="#FACC15" />
              </svg>
              <span className="font-mono-num" data-testid="shop-coins">
                {save.coins.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-cyan-400/35 bg-cyan-500/12 px-2 py-0.5 text-xs font-black text-cyan-300 sm:gap-1.5 sm:px-3 sm:py-1 sm:text-sm">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true">
                <polygon points="12,2 21,9.5 12,22 3,9.5" fill="#06B6D4" />
                <polygon points="12,2 17,9.5 12,22 7,9.5" fill="#67E8F9" opacity="0.88" />
              </svg>
              <span className="font-mono-num" data-testid="shop-gems">
                {save.gems.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Segmented Tabs */}
            <div
              className="flex items-center gap-0.5 rounded-xl border border-white/12 bg-[#080C12] p-0.5 sm:gap-1 sm:p-1"
              role="tablist"
            >
              {(
                [
                  ['gems', 'الجواهر'],
                  ['bundles', 'السيارات والحزم'],
                  ['perks', 'المزايا'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-testid={`shop-tab-${id}`}
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`min-h-[28px] whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-black transition-all active:scale-95 sm:min-h-[34px] sm:px-3.5 sm:text-xs ${
                    tab === id
                      ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="shop-close-btn"
              onClick={onClose}
              aria-label="إغلاق المتجر"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-slate-200 transition-all hover:bg-white/15 active:scale-95 sm:h-9 sm:w-9"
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
        </div>

        {/* Scrollable Content */}
        <div className="modal-scroll flex-1 overflow-y-auto p-3.5 sm:p-5">
          {/* TAB 1: GEMS PACKS */}
          {tab === 'gems' && (
            <div className="space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 [@media(max-height:420px)]:hidden">
                <div>
                  <h3 className="font-display text-base font-black text-white sm:text-xl">
                    حزم الجواهر النادرة
                  </h3>
                  <p className="text-xs text-slate-300 sm:text-sm">
                    استخدم الجواهر لفتح المركبات الخارقة، الترقيات الفورية، وإكمال السباقات بلا خسارة.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
                {GEMS_PACK_ORDER.map((id) => {
                  const product = STORE_PRODUCTS[id];
                  const isBuying = purchasingId === id;
                  const tier =
                    id === 'gems_pack_large'
                      ? 'large'
                      : id === 'gems_pack_medium'
                        ? 'medium'
                        : 'small';
                  const highlightBorder =
                    product.badgeTone === 'amber'
                      ? 'border-amber-400/60 shadow-[0_0_26px_rgba(245,158,11,0.18)]'
                      : product.badgeTone === 'emerald'
                        ? 'border-emerald-400/55 shadow-[0_0_26px_rgba(16,185,129,0.18)]'
                        : 'border-white/14';

                  return (
                    <div
                      key={id}
                      data-testid={`shop-product-${id}`}
                      className={`carbon-subcard relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 transition-all hover:border-cyan-300/60 ${highlightBorder}`}
                    >
                      {product.badgeText && (
                        <div
                          className={`absolute left-3 top-3 rounded-lg px-2.5 py-0.5 text-[11px] font-black ${
                            product.badgeTone === 'amber'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-emerald-400 text-slate-950'
                          }`}
                        >
                          {product.badgeText}
                        </div>
                      )}

                      <div>
                        <div className="mt-2 flex h-20 items-center justify-center">
                          <GemPackArt tier={tier} />
                        </div>

                        <div className="mt-3 text-center">
                          <div className="font-mono-num text-3xl font-black text-cyan-300 tabular-nums">
                            +{product.gemsAwarded}
                          </div>
                          <div className="mt-0.5 text-xs font-extrabold text-cyan-100/80">
                            جوهرة نادرة
                          </div>
                          <h4 className="mt-2.5 font-display text-base font-black text-white">
                            {product.title}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">
                            {product.subtitle}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid={`buy-${id}`}
                        disabled={busy}
                        onClick={() => onPurchaseProduct(id)}
                        className={`mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-display text-base font-black transition-all active:scale-95 disabled:cursor-wait disabled:opacity-60 ${
                          product.badgeTone === 'amber'
                            ? 'bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 text-slate-950 shadow-[0_6px_20px_rgba(245,158,11,0.35)] hover:brightness-105'
                            : product.badgeTone === 'emerald'
                              ? 'bg-gradient-to-l from-emerald-300 via-emerald-400 to-teal-400 text-slate-950 shadow-[0_6px_20px_rgba(16,185,129,0.35)] hover:brightness-105'
                              : 'border border-cyan-300/50 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                        }`}
                      >
                        {isBuying ? (
                          <span>جاري الشراء...</span>
                        ) : (
                          <>
                            <span>شراء</span>
                            <span className="font-mono-num" dir="ltr">
                              {product.priceDisplay}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: PRO VEHICLES & BUNDLES */}
          {tab === 'bundles' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-black text-white sm:text-xl">
                  السيارات الاحترافية والحزم الحصرية
                </h3>
                <p className="text-xs text-slate-300 sm:text-sm">
                  مركبات نادرة بأداء فائق وتجهيزات جاهزة لاقتحام أصعب المراحل والقمم.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* PRO Bundle Card: الوحش الصحراوي PRO + 100 Gems */}
                <div
                  data-testid="shop-product-pro_bundle_car"
                  className="carbon-subcard relative flex flex-col justify-between overflow-hidden rounded-2xl border border-amber-400/55 p-5 shadow-[0_0_28px_rgba(245,158,11,0.16)]"
                >
                  <div className="absolute left-3.5 top-3.5 rounded-lg bg-gradient-to-l from-amber-300 to-yellow-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950">
                    حزمة PRO · +100 جوهرة
                  </div>

                  <div>
                    <div className="rounded-xl border border-amber-400/25 bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.22),rgba(8,12,18,0.92)_75%)] px-3 py-2">
                      <ProVehicleCanvas vehicleId="desert_beast" />
                    </div>

                    <div className="mt-3.5 flex items-baseline justify-between gap-2">
                      <h4 className="font-display text-xl font-black text-white">
                        {desertBeastCfg.name}
                      </h4>
                      <span className="text-xs font-extrabold text-amber-300">
                        ترقيات مستوى 8/10
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {desertBeastCfg.tagline} — يشمل 100 جوهرة نادرة فورية!
                    </p>

                    {/* Special Ability Highlight */}
                    <div className="mt-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                        <span>★</span>
                        <span>ميزة خاصة: {desertBeastCfg.perk.name}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/85">
                        {desertBeastCfg.perk.description}
                      </p>
                    </div>

                    {/* Stat Bars */}
                    <div className="mt-3 space-y-2">
                      {(
                        [
                          ['السرعة القصوى', beastRatings.speedPct, 'from-amber-400 to-yellow-300'],
                          ['عزم التسلق', beastRatings.torquePct, 'from-orange-400 to-amber-300'],
                          ['ثبات الإطارات', beastRatings.gripPct, 'from-emerald-400 to-teal-300'],
                        ] as const
                      ).map(([label, pct, grad]) => (
                        <div key={label} className="flex items-center gap-2.5 text-[11px]">
                          <span className="w-24 shrink-0 font-bold text-slate-300">{label}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800/95">
                            <div
                              className={`h-full rounded-full bg-gradient-to-l ${grad}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-9 text-left font-mono-num font-bold text-amber-200 tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5">
                    {desertBeastOwned ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectVehicle('desert_beast');
                            onDriveNow();
                          }}
                          className="min-h-[46px] flex-1 rounded-xl bg-gradient-to-l from-emerald-400 to-teal-400 px-4 py-2.5 font-display text-base font-black text-slate-950 transition-all hover:brightness-105 active:scale-95"
                        >
                          {save.selectedVehicle === 'desert_beast'
                            ? 'مختارة · انطلق الآن'
                            : 'اختر وانطلق الآن'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-testid="buy-pro_bundle_car"
                        disabled={busy}
                        onClick={() => onPurchaseProduct('pro_bundle_car')}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 px-4 py-2.5 font-display text-base font-black text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.38)] transition-all hover:brightness-105 active:scale-95 disabled:cursor-wait disabled:opacity-60"
                      >
                        {purchasingId === 'pro_bundle_car' ? (
                          <span>جاري فتح الحزمة...</span>
                        ) : (
                          <>
                            <span>شراء الحزمة</span>
                            <span className="font-mono-num" dir="ltr">
                              {STORE_PRODUCTS.pro_bundle_car.priceDisplay}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Exclusive Gems Pro Vehicle: صاروخ القمم */}
                <div
                  data-testid="shop-product-peak_rocket"
                  className="carbon-subcard relative flex flex-col justify-between overflow-hidden rounded-2xl border border-cyan-400/45 p-5 shadow-[0_0_26px_rgba(56,189,248,0.14)]"
                >
                  <div className="absolute left-3.5 top-3.5 rounded-lg bg-gradient-to-l from-cyan-300 to-sky-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950">
                    توربيني PRO
                  </div>

                  <div>
                    <div className="rounded-xl border border-cyan-400/25 bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.22),rgba(8,12,18,0.92)_75%)] px-3 py-2">
                      <ProVehicleCanvas vehicleId="peak_rocket" />
                    </div>

                    <div className="mt-3.5 flex items-baseline justify-between gap-2">
                      <h4 className="font-display text-xl font-black text-white">
                        {peakRocketCfg.name}
                      </h4>
                      <span className="text-xs font-extrabold text-cyan-300">
                        ترقيات مستوى 6/10
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {peakRocketCfg.tagline}
                    </p>

                    {/* Special Ability Highlight */}
                    <div className="mt-3 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-cyan-300">
                        <span>★</span>
                        <span>ميزة خاصة: {peakRocketCfg.perk.name}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-cyan-100/85">
                        {peakRocketCfg.perk.description}
                      </p>
                    </div>

                    {/* Stat Bars */}
                    <div className="mt-3 space-y-2">
                      {(
                        [
                          ['السرعة القصوى', rocketRatings.speedPct, 'from-cyan-300 to-sky-400'],
                          ['عزم التسلق', rocketRatings.torquePct, 'from-sky-400 to-blue-400'],
                          ['ثبات الإطارات', rocketRatings.gripPct, 'from-emerald-400 to-cyan-300'],
                        ] as const
                      ).map(([label, pct, grad]) => (
                        <div key={label} className="flex items-center gap-2.5 text-[11px]">
                          <span className="w-24 shrink-0 font-bold text-slate-300">{label}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800/95">
                            <div
                              className={`h-full rounded-full bg-gradient-to-l ${grad}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-9 text-left font-mono-num font-bold text-cyan-200 tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5">
                    {peakRocketOwned ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectVehicle('peak_rocket');
                          onDriveNow();
                        }}
                        className="min-h-[46px] w-full rounded-xl bg-gradient-to-l from-emerald-400 to-teal-400 px-4 py-2.5 font-display text-base font-black text-slate-950 transition-all hover:brightness-105 active:scale-95"
                      >
                        {save.selectedVehicle === 'peak_rocket'
                          ? 'مختارة · انطلق الآن'
                          : 'اختر وانطلق الآن'}
                      </button>
                    ) : save.gems >= peakRocketCfg.gemCost ? (
                      <button
                        type="button"
                        data-testid="buy-peak_rocket"
                        disabled={busy}
                        onClick={() => onUnlockGemVehicle('peak_rocket')}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-cyan-300 via-sky-400 to-blue-500 px-4 py-2.5 font-display text-base font-black text-slate-950 shadow-[0_8px_24px_rgba(56,189,248,0.36)] transition-all hover:brightness-105 active:scale-95"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                          <polygon points="12,2 21,9.5 12,22 3,9.5" fill="currentColor" />
                        </svg>
                        <span>فتح المركبة · {peakRocketCfg.gemCost} جوهرة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="buy-peak_rocket-need-gems"
                        onClick={() => setTab('gems')}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/12 px-4 py-2.5 text-sm font-black text-cyan-200 transition-all hover:border-cyan-300 hover:bg-cyan-500/20 active:scale-95"
                      >
                        <span>تحتاج {peakRocketCfg.gemCost} جوهرة · احصل على الجواهر</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SPECIAL PERKS (REMOVE ADS + RESTORE PURCHASES) */}
          {tab === 'perks' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-lg font-black text-white sm:text-xl">
                  المزايا الخاصة
                </h3>
                <p className="text-xs text-slate-300 sm:text-sm">
                  حسّن تجربتك الدائمة في قمة السرعة بدون انقطاع.
                </p>
              </div>

              {/* Remove Ads Featured Card */}
              <div
                data-testid="shop-product-remove_ads"
                className={`carbon-subcard flex flex-col items-start justify-between gap-5 rounded-2xl border p-5 sm:flex-row sm:items-center sm:p-6 ${
                  removeAdsOwned
                    ? 'border-emerald-400/55 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
                    : 'border-cyan-400/45 shadow-[0_0_26px_rgba(56,189,248,0.14)]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${
                      removeAdsOwned
                        ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-300'
                        : 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-7 w-7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 3l7 3v6c0 4.5-3 8.2-7 9-4-.8-7-4.5-7-9V6l7-3z"
                      />
                      {removeAdsOwned ? (
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 12.5l2.5 2.5 4.5-5" />
                      ) : (
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 9l6 6M15 9l-6 6" />
                      )}
                    </svg>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-display text-xl font-black text-white">
                        {STORE_PRODUCTS.remove_ads.title}
                      </h4>
                      <span className="text-xs font-bold text-cyan-300">
                        · دفع لمرة واحدة
                      </span>
                    </div>
                    <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                      {STORE_PRODUCTS.remove_ads.subtitle}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-slate-300">
                      <span className="text-emerald-300">✓ تعطيل الإعلانات البينية تلقائياً</span>
                      <span className="text-cyan-200">✓ بقاء إعلانات الجواهر والإنعاش الاختيارية</span>
                    </div>
                  </div>
                </div>

                <div className="w-full shrink-0 sm:w-44">
                  {removeAdsOwned ? (
                    <div
                      data-testid="remove-ads-owned-badge"
                      className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-500/18 px-4 py-2.5 font-display text-base font-black text-emerald-200"
                    >
                      مفعّلة للأبد ✓
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid="buy-remove_ads"
                      disabled={busy}
                      onClick={() => onPurchaseProduct('remove_ads')}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-cyan-300 via-sky-400 to-blue-500 px-5 py-2.5 font-display text-base font-black text-slate-950 shadow-[0_8px_24px_rgba(56,189,248,0.36)] transition-all hover:brightness-105 active:scale-95 disabled:cursor-wait disabled:opacity-60"
                    >
                      {purchasingId === 'remove_ads' ? (
                        <span>جاري التفعيل...</span>
                      ) : (
                        <>
                          <span>إزالة الإعلانات</span>
                          <span className="font-mono-num" dir="ltr">
                            {STORE_PRODUCTS.remove_ads.priceDisplay}
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Restore Purchases Footer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0A1019]/75 px-4 py-3">
                <p className="text-xs text-slate-400">
                  جاهز لـ Google Play Billing و RevenueCat على أندرويد — مشترياتك محفوظة تلقائياً على جهازك.
                </p>
                <button
                  type="button"
                  data-testid="restore-purchases-btn"
                  disabled={busy}
                  onClick={onRestorePurchases}
                  className="min-h-[38px] whitespace-nowrap rounded-lg border border-white/16 bg-white/6 px-4 py-1.5 text-xs font-extrabold text-slate-200 transition-all hover:border-amber-400/50 hover:bg-white/12 hover:text-white active:scale-95 disabled:opacity-50"
                >
                  {restoring ? 'جاري الاستعادة...' : 'استعادة المشتريات'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
