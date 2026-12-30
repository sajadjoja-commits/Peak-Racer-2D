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
      <svg viewBox="0 0 96 76" className="h-12 w-16 drop-shadow-[0_0_14px_rgba(34,211,238,0.45)]" aria-hidden="true">
        <polygon points="48,8 72,30 48,68 24,30" fill="#06B6D4" stroke="#083344" strokeWidth="2.4" />
        <polygon points="48,8 62,30 48,68 34,30" fill="#67E8F9" opacity="0.9" />
        <polygon points="48,14 57,30 48,38 39,30" fill="#ECFEFF" opacity="0.95" />
      </svg>
    );
  }
  if (tier === 'medium') {
    return (
      <svg viewBox="0 0 112 76" className="h-12 w-20 drop-shadow-[0_0_18px_rgba(251,191,36,0.42)]" aria-hidden="true">
        <polygon points="28,24 44,40 28,66 12,40" fill="#0891B2" stroke="#083344" strokeWidth="2" />
        <polygon points="84,24 100,40 84,66 68,40" fill="#0891B2" stroke="#083344" strokeWidth="2" />
        <polygon points="56,6 82,30 56,70 30,30" fill="#06B6D4" stroke="#083344" strokeWidth="2.5" />
        <polygon points="56,6 70,30 56,70 42,30" fill="#67E8F9" opacity="0.92" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 128 76" className="h-12 w-24 drop-shadow-[0_0_20px_rgba(16,185,129,0.5)]" aria-hidden="true">
      <ellipse cx="64" cy="64" rx="48" ry="8" fill="#F59E0B" opacity="0.28" />
      <polygon points="22,26 36,42 22,64 8,42" fill="#0E7490" stroke="#083344" strokeWidth="1.8" />
      <polygon points="106,26 120,42 106,64 92,42" fill="#0E7490" stroke="#083344" strokeWidth="1.8" />
      <polygon points="42,16 58,36 42,66 26,36" fill="#0891B2" stroke="#083344" strokeWidth="2" />
      <polygon points="86,16 102,36 86,66 70,36" fill="#0891B2" stroke="#083344" strokeWidth="2" />
      <polygon points="64,4 90,28 64,70 38,28" fill="#22D3EE" stroke="#083344" strokeWidth="2.5" />
      <polygon points="64,4 78,28 64,70 50,28" fill="#A5F3FC" opacity="0.92" />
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
  return <canvas ref={ref} className="h-[74px] w-full sm:h-[86px]" aria-label={VEHICLES[vehicleId].name} />;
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

  const desertBeastStats = computeEffectiveStats(
    'desert_beast',
    desertBeastOwned ? save.upgrades.desert_beast : { engine: 8, suspension: 8, tires: 8, fuel: 8, awd: 8 },
    'nitro',
    save.gadgetLevels
  );
  const peakRocketStats = computeEffectiveStats(
    'peak_rocket',
    peakRocketOwned ? save.upgrades.peak_rocket : { engine: 6, suspension: 6, tires: 6, fuel: 6, awd: 6 },
    'nitro',
    save.gadgetLevels
  );

  const beastRatings = computeVehicleRatings(desertBeastStats);
  const rocketRatings = computeVehicleRatings(peakRocketStats);

  return (
    <StudioModalBackdrop ariaLabel="متجر قمة السرعة" testId="shop-modal" accent="amber">
      <div className="carbon-panel racing-modal-enter relative flex max-h-[92dvh] w-full max-w-[790px] flex-col overflow-hidden rounded-2xl border border-amber-400/32 shadow-[0_24px_60px_rgba(0,0,0,0.78)]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-amber-400 via-yellow-200 to-cyan-400"
          aria-hidden="true"
        />

        {/* Compact Top Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#090F18]/92 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-1.5">
            <h2 className="anime-skew rounded-md border border-amber-400/55 bg-amber-500/18 px-2.5 py-0.5 font-display text-sm font-black text-white">
              <span className="anime-unskew block">المتجر</span>
            </h2>
            <span className="font-mono-num rounded-lg border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-black text-amber-300" data-testid="shop-coins">
              {save.coins.toLocaleString()}
            </span>
            <span className="font-mono-num rounded-lg border border-cyan-400/35 bg-cyan-500/12 px-2 py-0.5 text-[11px] font-black text-cyan-200" data-testid="shop-gems">
              ♦ {save.gems.toLocaleString()}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-xl border border-white/12 bg-[#070B12] p-0.5" role="tablist">
              {(
                [
                  ['gems', 'الجواهر'],
                  ['bundles', 'سيارات PRO'],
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
                  className={`min-h-[26px] whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[11px] font-black transition-all active:scale-95 ${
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
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/6 text-slate-200 transition-all hover:border-amber-400/60 hover:text-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Single-Viewport Horizontal Card Deck Content */}
        <div className="modal-scroll flex flex-1 flex-col justify-center overflow-y-auto p-3 sm:p-4">
          {/* TAB 1: 3-CARD HORIZONTAL GEM DECK */}
          {tab === 'gems' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {GEMS_PACK_ORDER.map((id) => {
                const product = STORE_PRODUCTS[id];
                const isBuying = purchasingId === id;
                const tier = id === 'gems_pack_large' ? 'large' : id === 'gems_pack_medium' ? 'medium' : 'small';
                const highlightBorder =
                  product.badgeTone === 'amber'
                    ? 'border-amber-400/65 shadow-[0_0_22px_rgba(245,158,11,0.2)]'
                    : product.badgeTone === 'emerald'
                      ? 'border-emerald-400/60 shadow-[0_0_22px_rgba(16,185,129,0.2)]'
                      : 'border-white/14';

                return (
                  <div
                    key={id}
                    data-testid={`shop-product-${id}`}
                    className={`carbon-subcard relative flex flex-col justify-between overflow-hidden rounded-xl border p-3.5 text-center transition-all hover:border-cyan-300/65 ${highlightBorder}`}
                  >
                    {product.badgeText && (
                      <span
                        className={`absolute left-2.5 top-2.5 rounded px-2 py-0.5 text-[9px] font-black ${
                          product.badgeTone === 'amber'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-emerald-400 text-slate-950'
                        }`}
                      >
                        {product.badgeText}
                      </span>
                    )}

                    <div className="flex flex-col items-center pt-1">
                      <GemPackArt tier={tier} />
                      <div className="font-mono-num mt-1.5 text-2xl font-black text-cyan-300">
                        +{product.gemsAwarded}
                      </div>
                      <div className="text-[11px] font-black text-white">{product.title}</div>
                      <div className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">
                        {product.subtitle}
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`buy-${id}`}
                      disabled={busy}
                      onClick={() => onPurchaseProduct(id)}
                      className={`mt-3 flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 font-display text-xs font-black transition-all active:scale-95 disabled:opacity-60 ${
                        product.badgeTone === 'amber'
                          ? 'bg-gradient-to-l from-amber-300 to-orange-400 text-slate-950'
                          : product.badgeTone === 'emerald'
                            ? 'bg-gradient-to-l from-emerald-300 to-teal-400 text-slate-950'
                            : 'border border-cyan-300/50 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                      }`}
                    >
                      {isBuying ? (
                        <span>جاري...</span>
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
          )}

          {/* TAB 2: 2-CARD PRO SHOWROOM */}
          {tab === 'bundles' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {/* Desert Beast PRO */}
              <div
                data-testid="shop-product-pro_bundle_car"
                className="carbon-subcard relative flex flex-col justify-between rounded-xl border border-amber-400/55 p-3 shadow-[0_0_22px_rgba(245,158,11,0.16)]"
              >
                <span className="absolute left-2.5 top-2.5 rounded bg-amber-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                  PRO · +100 ♦
                </span>
                <div>
                  <div className="rounded-lg border border-amber-400/20 bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.2),rgba(8,12,18,0.92)_75%)] px-2 py-1">
                    <ProVehicleCanvas vehicleId="desert_beast" />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <h4 className="font-display text-sm font-black text-white">{desertBeastCfg.name}</h4>
                    <span className="text-[10px] font-black text-amber-300">Lv.8/10</span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-bold text-amber-200/90">
                    ★ {desertBeastCfg.perk.name}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono-num text-[10px] font-black">
                    <div className="rounded bg-white/6 py-1 text-amber-200">سرعة {beastRatings.speedPct}%</div>
                    <div className="rounded bg-white/6 py-1 text-orange-200">عزم {beastRatings.torquePct}%</div>
                    <div className="rounded bg-white/6 py-1 text-emerald-200">ثبات {beastRatings.gripPct}%</div>
                  </div>
                </div>

                <div className="mt-2.5">
                  {desertBeastOwned ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectVehicle('desert_beast');
                        onDriveNow();
                      }}
                      className="min-h-[34px] w-full rounded-lg bg-gradient-to-l from-emerald-400 to-teal-400 text-xs font-black text-slate-950 active:scale-95"
                    >
                      مملوكة · انطلق الآن
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="buy-pro_bundle_car"
                      disabled={busy}
                      onClick={() => onPurchaseProduct('pro_bundle_car')}
                      className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-l from-amber-300 to-orange-400 text-xs font-black text-slate-950 active:scale-95 disabled:opacity-60"
                    >
                      <span>{purchasingId === 'pro_bundle_car' ? 'جاري...' : 'شراء الحزمة'}</span>
                      <span className="font-mono-num" dir="ltr">
                        {STORE_PRODUCTS.pro_bundle_car.priceDisplay}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Peak Rocket PRO */}
              <div
                data-testid="shop-product-peak_rocket"
                className="carbon-subcard relative flex flex-col justify-between rounded-xl border border-cyan-400/50 p-3 shadow-[0_0_22px_rgba(56,189,248,0.14)]"
              >
                <span className="absolute left-2.5 top-2.5 rounded bg-cyan-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                  توربيني PRO
                </span>
                <div>
                  <div className="rounded-lg border border-cyan-400/20 bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.2),rgba(8,12,18,0.92)_75%)] px-2 py-1">
                    <ProVehicleCanvas vehicleId="peak_rocket" />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <h4 className="font-display text-sm font-black text-white">{peakRocketCfg.name}</h4>
                    <span className="text-[10px] font-black text-cyan-300">Lv.6/10</span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-bold text-cyan-200/90">
                    ★ {peakRocketCfg.perk.name}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono-num text-[10px] font-black">
                    <div className="rounded bg-white/6 py-1 text-cyan-200">سرعة {rocketRatings.speedPct}%</div>
                    <div className="rounded bg-white/6 py-1 text-sky-200">عزم {rocketRatings.torquePct}%</div>
                    <div className="rounded bg-white/6 py-1 text-emerald-200">ثبات {rocketRatings.gripPct}%</div>
                  </div>
                </div>

                <div className="mt-2.5">
                  {peakRocketOwned ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectVehicle('peak_rocket');
                        onDriveNow();
                      }}
                      className="min-h-[34px] w-full rounded-lg bg-gradient-to-l from-emerald-400 to-teal-400 text-xs font-black text-slate-950 active:scale-95"
                    >
                      مملوكة · انطلق الآن
                    </button>
                  ) : save.gems >= peakRocketCfg.gemCost ? (
                    <button
                      type="button"
                      data-testid="buy-peak_rocket"
                      disabled={busy}
                      onClick={() => onUnlockGemVehicle('peak_rocket')}
                      className="min-h-[34px] w-full rounded-lg bg-gradient-to-l from-cyan-300 to-sky-400 text-xs font-black text-slate-950 active:scale-95"
                    >
                      فتح بـ {peakRocketCfg.gemCost} ♦
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="buy-peak_rocket-need-gems"
                      onClick={() => setTab('gems')}
                      className="min-h-[34px] w-full rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-[11px] font-black text-cyan-200 active:scale-95"
                    >
                      تحتاج {peakRocketCfg.gemCost} ♦ · احصل على الجواهر
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SPECIAL PERKS */}
          {tab === 'perks' && (
            <div className="space-y-2.5">
              <div
                data-testid="shop-product-remove_ads"
                className={`carbon-subcard flex flex-col items-start justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                  removeAdsOwned ? 'border-emerald-400/55' : 'border-cyan-400/45'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-display text-base font-black text-white">
                      {STORE_PRODUCTS.remove_ads.title}
                    </h4>
                    <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-black text-cyan-200">
                      دفع لمرة واحدة
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    إلغاء الإعلانات البينية للأبد مع إبقاء إعلانات الجواهر والإنعاش الاختيارية.
                  </p>
                </div>

                {removeAdsOwned ? (
                  <div
                    data-testid="remove-ads-owned-badge"
                    className="flex min-h-[36px] shrink-0 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-500/18 px-4 text-xs font-black text-emerald-200"
                  >
                    مفعّلة للأبد ✓
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="buy-remove_ads"
                    disabled={busy}
                    onClick={() => onPurchaseProduct('remove_ads')}
                    className="flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-l from-cyan-300 to-sky-400 px-4 text-xs font-black text-slate-950 active:scale-95 disabled:opacity-60"
                  >
                    <span>{purchasingId === 'remove_ads' ? 'جاري...' : 'إزالة الإعلانات'}</span>
                    <span className="font-mono-num" dir="ltr">
                      {STORE_PRODUCTS.remove_ads.priceDisplay}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0A1019]/80 px-3.5 py-2.5">
                <span className="text-[11px] font-bold text-slate-400">
                  مشترياتك محفوظة تلقائياً على جهازك
                </span>
                <button
                  type="button"
                  data-testid="restore-purchases-btn"
                  disabled={busy}
                  onClick={onRestorePurchases}
                  className="min-h-[30px] rounded-lg border border-white/15 bg-white/8 px-3 py-1 text-[11px] font-black text-slate-200 hover:bg-white/15 active:scale-95 disabled:opacity-50"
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
