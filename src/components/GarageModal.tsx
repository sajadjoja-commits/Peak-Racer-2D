import React, { useEffect, useRef, useState } from 'react';
import {
  computeEffectiveStats,
  computeVehicleRatings,
  GADGET_ORDER,
  GADGETS,
  getGadgetUpgradeCost,
  getUpgradeCost,
  getUpgradeGemCost,
  MAX_UPGRADE_LEVEL,
  UPGRADE_META,
  UPGRADE_ORDER,
  VEHICLE_ORDER,
  VEHICLES,
} from '../game/progression';
import { formatCooldownSeconds } from '../game/ads';
import { renderVehiclePreviewCanvas } from '../game/renderer';
import type { GadgetId, SaveData, UpgradeKey, VehicleId, VehiclePerkId } from '../game/types';
import type { ShopTab } from './ShopModal';
import { StudioModalBackdrop } from './StudioModalBackdrop';

const UPGRADE_ACCENTS: Record<UpgradeKey, { color: string; bg: string; border: string }> = {
  engine: { color: '#F59E0B', bg: 'bg-amber-500/15', border: 'border-amber-400/35' },
  suspension: { color: '#38BDF8', bg: 'bg-sky-500/15', border: 'border-sky-400/35' },
  tires: { color: '#FB923C', bg: 'bg-orange-500/15', border: 'border-orange-400/35' },
  fuel: { color: '#22C55E', bg: 'bg-emerald-500/15', border: 'border-emerald-400/35' },
  awd: { color: '#A855F7', bg: 'bg-purple-500/15', border: 'border-purple-400/35' },
};

const UpgradeIcon: React.FC<{ type: UpgradeKey }> = ({ type }) => {
  switch (type) {
    case 'engine':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-amber-300" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h10v10H7zM4 10h3M4 14h3M17 10h3M17 14h3M10 4v3M14 4v3M12 10l-1.5 2.5h3L12 15" />
        </svg>
      );
    case 'suspension':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-sky-300" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3m0 12v3M8 6h8M8 18h8M9 8.5l6 2-6 2 6 2-6 2" />
        </svg>
      );
    case 'tires':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-orange-300" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3.5" />
          <path strokeLinecap="round" d="M12 4v4.5M12 15.5V20M4 12h4.5M15.5 12H20" />
        </svg>
      );
    case 'fuel':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v12H6V7zM16 10h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 1-3 0v-3M9 9h4M10 13l2 3m0-3l-2 3" />
        </svg>
      );
    case 'awd':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-purple-300" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
          <rect x="4" y="4" width="4" height="6" rx="1" />
          <rect x="16" y="4" width="4" height="6" rx="1" />
          <rect x="4" y="14" width="4" height="6" rx="1" />
          <rect x="16" y="14" width="4" height="6" rx="1" />
          <path strokeLinecap="round" d="M8 7h8M8 17h8M12 7v10" />
        </svg>
      );
  }
};

const GadgetIcon: React.FC<{ id: GadgetId; color: string }> = ({ id, color }) => {
  if (id === 'nitro') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" style={{ color }} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
      </svg>
    );
  }
  if (id === 'magnet') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" style={{ color }} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" style={{ color }} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l9-7 9 7-9 3-9-3zM12 15v6" />
    </svg>
  );
};

interface GarageModalProps {
  save: SaveData;
  freeGemCooldownMs: number;
  adBusy?: boolean;
  onWatchFreeGemAd: () => void;
  onOpenShop: (tab?: ShopTab) => void;
  onClose: () => void;
  onDriveNow: () => void;
  onPurchaseUpgrade: (vehicleId: VehicleId, key: UpgradeKey) => void;
  onPurchaseUpgradeWithGems: (vehicleId: VehicleId, key: UpgradeKey) => void;
  onSelectOrUnlockVehicle: (vehicleId: VehicleId) => void;
  onUnlockVehicleWithGems: (vehicleId: VehicleId) => void;
  onEquipOrUnlockGadget: (gadgetId: GadgetId) => void;
  onUpgradeGadget: (gadgetId: GadgetId) => void;
}

type GarageTab = 'upgrades' | 'vehicles' | 'gadgets';

export const GarageModal: React.FC<GarageModalProps> = ({
  save,
  freeGemCooldownMs,
  adBusy = false,
  onWatchFreeGemAd,
  onOpenShop,
  onClose,
  onDriveNow,
  onPurchaseUpgrade,
  onPurchaseUpgradeWithGems,
  onSelectOrUnlockVehicle,
  onUnlockVehicleWithGems,
  onEquipOrUnlockGadget,
  onUpgradeGadget,
}) => {
  const [tab, setTab] = useState<GarageTab>('upgrades');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedVehicleCfg = VEHICLES[save.selectedVehicle];
  const vehicleUpgrades = save.upgrades[save.selectedVehicle];
  const effStats = computeEffectiveStats(
    save.selectedVehicle,
    vehicleUpgrades,
    save.equippedGadget,
    save.gadgetLevels
  );

  // Unified 0..100 performance ratings shared with Shop
  const { speedPct, torquePct, gripPct } = computeVehicleRatings(effStats);

  const renderPerkIcon = (perkId: VehiclePerkId) => {
    switch (perkId) {
      case 'eco_climber':
        return (
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3c4.5 2 7 6.5 7 11a7 7 0 1 1-14 0c0-4.5 2.5-9 7-11z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6M9.5 13.5L12 11l2.5 2.5" />
          </svg>
        );
      case 'turbo_landing':
        return (
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true">
            <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
          </svg>
        );
      case 'terrain_crusher':
        return (
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 18l5-8 4 5 3-4 6 7H3z" />
          </svg>
        );
      case 'gold_rollcage':
        return (
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 4.6-3 8.5-7 10-4-1.5-7-5.4-7-10V6l7-3z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12l1.8 1.8 3.6-3.8" />
          </svg>
        );
      case 'aero_jet':
        return (
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3c3.5 2.5 5 6.5 5 11l-5 3-5-3c0-4.5 1.5-8.5 5-11z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M7 13l-4 3 4 1M17 13l4 3-4 1" />
          </svg>
        );
    }
  };

  useEffect(() => {
    if (previewCanvasRef.current) {
      renderVehiclePreviewCanvas(
        previewCanvasRef.current,
        save.selectedVehicle,
        save.equippedGadget
      );
    }
  }, [save.selectedVehicle, save.equippedGadget, tab]);

  return (
    <StudioModalBackdrop
      ariaLabel="الكراج والترقيات"
      testId="garage-modal"
      accent="sky"
    >
      <div className="carbon-panel racing-modal-enter relative flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-sky-400/28">
        {/* Top metallic sky-gold accent bar */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-sky-400 via-cyan-200 to-amber-400"
          aria-hidden="true"
        />
        {/* Top Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#0A1019]/85 px-3 py-2 sm:gap-2 sm:px-5 sm:py-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            <h2 className="anime-skew rounded-lg border border-sky-400/50 bg-sky-500/18 px-2.5 py-0.5 font-display text-base font-black text-white sm:text-xl lg:text-2xl">
              <span className="anime-unskew block">الكراج</span>
            </h2>
            {/* Coins Balance */}
            <div className="flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-xs font-black text-amber-300 sm:gap-1.5 sm:px-3 sm:py-1 sm:text-sm">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="#D97706" />
                <circle cx="12" cy="12" r="7.5" fill="#FACC15" />
              </svg>
              <span className="font-mono-num" data-testid="garage-coins">
                {save.coins.toLocaleString()}
              </span>
            </div>
            {/* Rare Gems Balance + Quick Shop (+) Button */}
            <div className="flex items-center gap-1 rounded-xl border border-cyan-400/35 bg-cyan-500/12 py-0.5 pl-1 pr-2 text-xs font-black text-cyan-300 sm:gap-1.5 sm:py-1 sm:pl-1.5 sm:pr-3 sm:text-sm">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true">
                <polygon points="12,2 21,9.5 12,22 3,9.5" fill="#06B6D4" />
                <polygon points="12,2 17,9.5 12,22 7,9.5" fill="#67E8F9" opacity="0.88" />
              </svg>
              <span className="font-mono-num" data-testid="garage-gems">
                {save.gems.toLocaleString()}
              </span>
              <button
                type="button"
                data-testid="garage-gems-plus-btn"
                onClick={() => onOpenShop('gems')}
                aria-label="شراء جواهر من المتجر"
                title="شراء جواهر"
                className="mr-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-cyan-400 to-sky-500 text-xs font-black leading-none text-slate-950 transition-all hover:brightness-110 active:scale-95 sm:h-6 sm:w-6 sm:text-sm"
              >
                +
              </button>
            </div>
            {/* Garage Quick Shop Button */}
            <button
              type="button"
              data-testid="garage-open-shop-btn"
              onClick={() => onOpenShop('gems')}
              title="المتجر"
              className="flex h-7 items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/16 px-2 text-[11px] font-black text-amber-200 transition-all hover:border-amber-300 hover:bg-amber-500/26 active:scale-95 sm:h-8 sm:gap-1.5 sm:px-2.5 sm:text-xs"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5 shrink-0 text-amber-300"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 7h12l1 13H5L6 7z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 7V6a3 3 0 0 1 6 0v1" />
              </svg>
              <span className="hidden whitespace-nowrap md:inline">المتجر</span>
            </button>
            {/* Optional Free Gem Rewarded Ad Button */}
            <button
              type="button"
              data-testid="garage-free-gem-ad-btn"
              disabled={adBusy || freeGemCooldownMs > 0}
              onClick={onWatchFreeGemAd}
              title="شاهد إعلاناً للحصول على جوهرة مجانية"
              className={`flex h-7 items-center gap-1 rounded-xl border px-2 text-[11px] font-black transition-all active:scale-95 sm:h-8 sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                freeGemCooldownMs > 0
                  ? 'cursor-not-allowed border-white/10 bg-slate-800/70 text-slate-400'
                  : 'border-emerald-400/55 bg-emerald-500/18 text-emerald-200 hover:border-emerald-300 hover:bg-emerald-500/28'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className={`h-3.5 w-3.5 shrink-0 ${freeGemCooldownMs > 0 ? 'text-slate-400' : 'text-emerald-300'}`}
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11.1-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z" />
              </svg>
              <span className="whitespace-nowrap">
                {freeGemCooldownMs > 0 ? (
                  <span className="font-mono-num" dir="ltr">
                    {formatCooldownSeconds(freeGemCooldownMs)}
                  </span>
                ) : (
                  <>
                    <span className="hidden lg:inline">جوهرة مجانية</span>
                    <span className="lg:hidden">+1 جوهرة</span>
                  </>
                )}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Segmented Tab Switcher */}
            <div
              className="flex items-center gap-0.5 rounded-xl border border-white/12 bg-[#080C12] p-0.5 sm:gap-1 sm:p-1"
              role="tablist"
            >
              {(
                [
                  ['upgrades', 'الترقيات'],
                  ['vehicles', 'المركبات'],
                  ['gadgets', 'المعدات'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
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
              onClick={onClose}
              aria-label="إغلاق الكراج"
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
        </div>

        {/* Scrollable Showroom + Tab Body so short landscape screens always have room for cards */}
        <div className="modal-scroll flex-1 overflow-y-auto">
        {/* Glowing Spotlight Turntable Vehicle Showroom Pedestal */}
        <div className="garage-spotlight-stage relative flex flex-col items-center justify-between gap-2.5 overflow-hidden border-b border-white/10 px-3.5 py-2.5 sm:flex-row sm:gap-4 sm:px-5 sm:py-3.5">
          {/* Top spotlight fixture flare */}
          <div
            className="pointer-events-none absolute left-1/2 top-0 h-1 w-44 -translate-x-1/2 rounded-b-full bg-gradient-to-r from-transparent via-sky-300/80 to-transparent shadow-[0_0_24px_rgba(56,189,248,0.8)]"
            aria-hidden="true"
          />

          <div className="flex flex-col items-center gap-3 sm:flex-row">
            {/* Illuminated Turntable Pedestal + Live Vehicle Canvas */}
            <div className="relative flex flex-col items-center">
              <div className="relative overflow-hidden rounded-2xl border border-sky-400/30 bg-[#080E18]/90 px-2 pb-1.5 pt-1 shadow-[0_14px_34px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(125,211,252,0.22)]">
                {/* Volumetric overhead cone glow */}
                <div
                  className="pointer-events-none absolute inset-x-4 top-0 h-12 bg-gradient-to-b from-sky-400/20 via-amber-400/8 to-transparent"
                  aria-hidden="true"
                />
                <canvas
                  ref={previewCanvasRef}
                  className="relative z-10 h-[84px] w-[190px] shrink-0 sm:h-[96px] sm:w-[220px] lg:h-[114px] lg:w-[258px]"
                  aria-label={`معاينة ${selectedVehicleCfg.name}`}
                />
                {/* Glowing Elliptical Turntable Floor Ring */}
                <div
                  className="turntable-ring pointer-events-none absolute bottom-1.5 left-1/2 h-5 w-[86%] -translate-x-1/2 rounded-[50%] border border-amber-300/45 shadow-[0_0_18px_rgba(245,158,11,0.35)]"
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute bottom-1 left-1/2 h-2 w-[72%] -translate-x-1/2 rounded-[50%] border border-sky-300/35"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="text-center sm:text-right">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="font-display text-2xl font-black text-white">
                  {selectedVehicleCfg.name}
                </span>
                <span
                  className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[11px] font-extrabold text-sky-200"
                >
                  {GADGETS[save.equippedGadget].shortLabel} م.{save.gadgetLevels[save.equippedGadget]}
                </span>
              </div>
              <p className="mt-1 max-w-sm text-xs text-slate-300 sm:text-sm">
                {selectedVehicleCfg.tagline}
              </p>

              {/* Active Vehicle Special Ability Strip */}
              <div
                data-testid="garage-active-perk"
                className="mt-2 inline-flex max-w-md items-center gap-2 rounded-xl border px-2.5 py-1 text-right text-[11px]"
                style={{
                  borderColor: `${selectedVehicleCfg.perk.accentColor}55`,
                  backgroundColor: `${selectedVehicleCfg.perk.accentColor}16`,
                }}
              >
                <span style={{ color: selectedVehicleCfg.perk.accentColor }}>
                  {renderPerkIcon(selectedVehicleCfg.perk.id)}
                </span>
                <span className="font-black text-white">{selectedVehicleCfg.perk.name}:</span>
                <span className="text-slate-200">{selectedVehicleCfg.perk.shortLabel}</span>
              </div>

              {/* Compact Live Performance Bars */}
              <div className="mt-2.5 grid grid-cols-3 gap-2.5 text-[10px] font-bold text-slate-300">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>السرعة</span>
                    <span className="font-mono-num text-amber-300">{speedPct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-amber-300 to-orange-500"
                      style={{ width: `${speedPct}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>العزم</span>
                    <span className="font-mono-num text-sky-300">{torquePct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-sky-300 to-blue-500"
                      style={{ width: `${torquePct}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>التماسك</span>
                    <span className="font-mono-num text-emerald-300">{gripPct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-emerald-300 to-emerald-500"
                      style={{ width: `${gripPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onDriveNow}
            className="inline-flex min-h-[46px] items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-l from-amber-300 via-amber-500 to-orange-500 px-7 py-2.5 font-display text-lg font-black text-slate-950 shadow-[0_8px_22px_rgba(245,158,11,0.38)] transition-all hover:brightness-105 active:scale-95"
          >
            انطلق الآن
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-4 sm:p-5">
          {tab === 'upgrades' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {UPGRADE_ORDER.map((key, idx) => {
                const meta = UPGRADE_META[key];
                const accent = UPGRADE_ACCENTS[key];
                const level = vehicleUpgrades[key];
                const isMax = level >= MAX_UPGRADE_LEVEL;
                const cost = getUpgradeCost(key, level);
                const gemCost = getUpgradeGemCost(level);
                const canAffordCoins = !isMax && save.coins >= cost;
                const canAffordGems = !isMax && save.gems >= gemCost;

                return (
                  <div
                    key={key}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className="carbon-subcard card-stagger relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-white/12 p-4"
                  >
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px]"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${accent.color}, transparent)`,
                      }}
                      aria-hidden="true"
                    />
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${accent.border} ${accent.bg}`}
                        >
                          <UpgradeIcon type={key} />
                        </div>
                        <div>
                          <h3 className="font-display text-xl font-black leading-tight text-white">
                            {meta.label}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-400">{meta.shortDesc}</p>
                        </div>
                      </div>
                      <span
                        className="font-mono-num shrink-0 rounded-lg border border-amber-400/25 bg-amber-500/12 px-2 py-0.5 text-xs font-black text-amber-300"
                        dir="ltr"
                        data-testid={`upgrade-level-${key}`}
                      >
                        {level}/{MAX_UPGRADE_LEVEL}
                      </span>
                    </div>

                    {/* Sleek 10-Segment Glowing Level Progress Bar */}
                    <div className="grid grid-cols-10 gap-1" aria-hidden="true">
                      {Array.from({ length: MAX_UPGRADE_LEVEL }).map((_, idx) => {
                        const filled = idx < level;
                        return (
                          <div
                            key={idx}
                            className={`h-2.5 rounded-sm transition-colors ${
                              filled
                                ? 'bg-gradient-to-t from-amber-500 to-yellow-300 shadow-[0_0_8px_rgba(251,191,36,0.45)]'
                                : 'bg-slate-800/90 ring-1 ring-white/5'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid={`upgrade-btn-${key}`}
                        disabled={!canAffordCoins}
                        onClick={() => onPurchaseUpgrade(save.selectedVehicle, key)}
                        className={`min-h-[42px] flex-1 rounded-xl px-3 py-2 text-xs font-black transition-all active:scale-95 sm:text-sm ${
                          isMax
                            ? 'cursor-default border border-emerald-400/35 bg-emerald-500/18 text-emerald-300'
                            : canAffordCoins
                              ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow hover:brightness-105'
                              : 'cursor-not-allowed bg-slate-800/90 text-slate-400'
                        }`}
                      >
                        {isMax
                          ? 'الحد الأقصى ✓'
                          : `ترقية · ${cost.toLocaleString()} عملة`}
                      </button>

                      {!isMax && (
                        <button
                          type="button"
                          data-testid={`upgrade-gem-btn-${key}`}
                          disabled={!canAffordGems}
                          onClick={() => onPurchaseUpgradeWithGems(save.selectedVehicle, key)}
                          title={`ترقية باستخدام ${gemCost} جوهرة`}
                          className={`flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-black transition-all active:scale-95 ${
                            canAffordGems
                              ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/35'
                              : 'cursor-not-allowed border-white/10 bg-slate-800/80 text-slate-500'
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                            <polygon points="12,2 21,9.5 12,22 3,9.5" fill="currentColor" />
                          </svg>
                          <span className="font-mono-num">{gemCost}</span>
                          <span>جوهرة</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'vehicles' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {VEHICLE_ORDER.map((vid, idx) => {
                const v = VEHICLES[vid];
                const unlocked = save.unlockedVehicles.includes(vid);
                const selected = save.selectedVehicle === vid;
                const canBuyCoins = !unlocked && save.coins >= v.cost;
                const canBuyGems = !unlocked && v.gemCost > 0 && save.gems >= v.gemCost;

                return (
                  <div
                    key={vid}
                    style={{ animationDelay: `${idx * 55}ms` }}
                    className={`carbon-subcard card-stagger relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl border p-4 transition-all ${
                      selected
                        ? 'border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.24)]'
                        : 'border-white/12 hover:border-sky-400/45'
                    }`}
                  >
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${v.primaryColor}, transparent)`,
                      }}
                      aria-hidden="true"
                    />
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-black text-white">
                          {v.name}
                        </h3>
                        <span
                          className="h-4 w-4 rounded-full border-2 border-white/40 shadow"
                          style={{ backgroundColor: v.primaryColor }}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {v.tagline}
                      </p>

                      {/* Vehicle Unique Special Ability Card */}
                      <div
                        data-testid={`vehicle-perk-${vid}`}
                        className="mt-3 rounded-xl border px-3 py-2"
                        style={{
                          borderColor: `${v.perk.accentColor}48`,
                          backgroundColor: `${v.perk.accentColor}14`,
                        }}
                      >
                        <div
                          className="flex items-center gap-1.5 text-xs font-black"
                          style={{ color: v.perk.accentColor }}
                        >
                          {renderPerkIcon(v.perk.id)}
                          <span>ميزة خاصة: {v.perk.name}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-200/90">
                          {v.perk.description}
                        </p>
                      </div>

                      {/* Clean numeric spec readout */}
                      <div className="mt-3 space-y-2 rounded-xl border border-white/8 bg-[#0A111A] p-3 text-xs">
                        <div className="flex justify-between text-slate-300">
                          <span>السرعة القصوى</span>
                          <span className="font-mono-num font-bold text-amber-300" dir="ltr">
                            {Math.round((v.baseMaxSpeed / 20) * 3.6)} KM/H
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>حجم الإطارات</span>
                          <span className="font-bold text-white">
                            {v.rearWheelRadius >= 28
                              ? 'عملاقة XL'
                              : v.rearWheelRadius >= 22
                                ? 'طرق وعرة'
                                : 'رياضية'}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>سعة الوقود</span>
                          <span className="font-mono-num font-bold text-sky-300">
                            {v.baseFuelSeconds} ثانية
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      {!unlocked && v.exclusiveTier === 'pro_bundle' ? (
                        <button
                          type="button"
                          onClick={() => onOpenShop('bundles')}
                          className="min-h-[42px] w-full rounded-xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 px-4 py-2 text-xs font-black text-slate-950 transition-all hover:brightness-105 active:scale-95 sm:text-sm"
                        >
                          حزمة PRO في المتجر · $3.99
                        </button>
                      ) : !unlocked && v.exclusiveTier === 'pro_gems' ? (
                        <button
                          type="button"
                          onClick={() => (canBuyGems ? onUnlockVehicleWithGems(vid) : onOpenShop('bundles'))}
                          className={`min-h-[42px] w-full rounded-xl px-4 py-2 text-xs font-black transition-all active:scale-95 sm:text-sm ${
                            canBuyGems
                              ? 'bg-gradient-to-l from-cyan-300 via-sky-400 to-blue-500 text-slate-950 hover:brightness-105'
                              : 'border border-cyan-400/40 bg-cyan-500/14 text-cyan-200 hover:bg-cyan-500/24'
                          }`}
                        >
                          {canBuyGems
                            ? `فتح فوري · ${v.gemCost} جوهرة`
                            : `حصري في المتجر · ${v.gemCost} جوهرة`}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={!unlocked && !canBuyCoins}
                            onClick={() => onSelectOrUnlockVehicle(vid)}
                            className={`min-h-[42px] w-full rounded-xl px-4 py-2 text-xs font-black transition-all active:scale-95 sm:text-sm ${
                              selected
                                ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-300'
                                : unlocked
                                  ? 'bg-white/12 text-white hover:bg-white/20'
                                  : canBuyCoins
                                    ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 hover:brightness-105'
                                    : 'cursor-not-allowed bg-slate-800 text-slate-400'
                            }`}
                          >
                            {selected
                              ? 'محددة حالياً ✓'
                              : unlocked
                                ? `اختيار ${v.name}`
                                : `شراء · ${v.cost.toLocaleString()} عملة`}
                          </button>

                          {!unlocked && v.gemCost > 0 && (
                            <button
                              type="button"
                              data-testid={`unlock-vehicle-gem-btn-${vid}`}
                              disabled={!canBuyGems}
                              onClick={() => onUnlockVehicleWithGems(vid)}
                              className={`flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all active:scale-95 ${
                                canBuyGems
                                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                                  : 'cursor-not-allowed border-white/8 bg-slate-900/60 text-slate-500'
                              }`}
                            >
                              <span>فتح فوري بـ {v.gemCost} جوهرة</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'gadgets' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {GADGET_ORDER.map((gid, idx) => {
                const g = GADGETS[gid];
                const unlocked = save.unlockedGadgets.includes(gid);
                const equipped = save.equippedGadget === gid;
                const level = save.gadgetLevels[gid] ?? 1;
                const isMax = level >= g.maxLevel;
                const upgCost = getGadgetUpgradeCost(gid, level);
                const canBuy = !unlocked && save.coins >= g.unlockCost;
                const canUpgrade = unlocked && !isMax && save.coins >= upgCost;

                return (
                  <div
                    key={gid}
                    style={{ animationDelay: `${idx * 55}ms` }}
                    className={`carbon-subcard card-stagger relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl border p-4 transition-all ${
                      equipped
                        ? 'border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.2)]'
                        : 'border-white/12 hover:border-sky-400/40'
                    }`}
                  >
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${g.accentColor}, transparent)`,
                      }}
                      aria-hidden="true"
                    />
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-slate-900/90"
                          >
                            <GadgetIcon id={gid} color={g.accentColor} />
                          </div>
                          <h3 className="font-display text-xl font-black text-white">
                            {g.name}
                          </h3>
                        </div>
                        <span
                          className="font-mono-num text-xs font-black"
                          dir="ltr"
                          style={{ color: g.accentColor }}
                        >
                          {level}/{g.maxLevel}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {g.description}
                      </p>

                      <div className="mt-3 grid grid-cols-5 gap-1.5" aria-hidden="true">
                        {Array.from({ length: g.maxLevel }).map((_, idx) => (
                          <div
                            key={idx}
                            className="h-2.5 rounded-sm"
                            style={{
                              backgroundColor: idx < level ? g.accentColor : '#1E293B',
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={!unlocked && !canBuy}
                        onClick={() => onEquipOrUnlockGadget(gid)}
                        className={`min-h-[42px] w-full rounded-xl px-4 py-2 text-xs font-black transition-all active:scale-95 sm:text-sm ${
                          equipped
                            ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-300'
                            : unlocked
                              ? 'bg-white/12 text-white hover:bg-white/20'
                              : canBuy
                                ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 hover:brightness-105'
                                : 'cursor-not-allowed bg-slate-800 text-slate-400'
                        }`}
                      >
                        {equipped
                          ? 'مفعّلة حالياً ✓'
                          : unlocked
                            ? `تفعيل ${g.name}`
                            : `فتح · ${g.unlockCost.toLocaleString()} عملة`}
                      </button>

                      {unlocked && (
                        <button
                          type="button"
                          disabled={!canUpgrade}
                          onClick={() => onUpgradeGadget(gid)}
                          className={`min-h-[38px] w-full rounded-xl px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                            isMax
                              ? 'cursor-default bg-white/5 text-slate-400'
                              : canUpgrade
                                ? 'border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                                : 'cursor-not-allowed bg-slate-800/80 text-slate-500'
                          }`}
                        >
                          {isMax
                            ? 'الأداة في الحد الأقصى'
                            : `ترقية للمستوى ${level + 1} · ${upgCost.toLocaleString()} عملة`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>
      </div>
    </StudioModalBackdrop>
  );
};
