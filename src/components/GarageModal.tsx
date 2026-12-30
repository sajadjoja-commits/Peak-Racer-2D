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
  VEHICLE_SKIN_ORDER,
  VEHICLE_SKINS,
  VEHICLES,
} from '../game/progression';
import { formatCooldownSeconds } from '../game/ads';
import { renderVehiclePreviewCanvas } from '../game/renderer';
import type {
  GadgetId,
  SaveData,
  UpgradeKey,
  VehicleId,
  VehicleSkinId,
} from '../game/types';
import type { ShopTab } from './ShopModal';
import { StudioModalBackdrop } from './StudioModalBackdrop';

const UPGRADE_ACCENTS: Record<UpgradeKey, { color: string; border: string }> = {
  engine: { color: '#F59E0B', border: 'border-amber-400/35' },
  suspension: { color: '#38BDF8', border: 'border-sky-400/35' },
  tires: { color: '#FB923C', border: 'border-orange-400/35' },
  fuel: { color: '#22C55E', border: 'border-emerald-400/35' },
  awd: { color: '#A855F7', border: 'border-purple-400/35' },
};

const MiniVehicleThumb: React.FC<{
  vehicleId: VehicleId;
  gadgetId: GadgetId;
  skinId: VehicleSkinId;
}> = ({ vehicleId, gadgetId, skinId }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      renderVehiclePreviewCanvas(ref.current, vehicleId, gadgetId, skinId);
    }
  }, [vehicleId, gadgetId, skinId]);

  return <canvas ref={ref} className="h-[68px] w-full" aria-label={VEHICLES[vehicleId].name} />;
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
  onEquipOrUnlockSkin: (vehicleId: VehicleId, skinId: VehicleSkinId) => void;
  onUnlockSkinWithGems: (vehicleId: VehicleId, skinId: VehicleSkinId) => void;
  onEquipOrUnlockGadget: (gadgetId: GadgetId) => void;
  onUpgradeGadget: (gadgetId: GadgetId) => void;
}

type GarageTab = 'upgrades' | 'vehicles' | 'skins' | 'gadgets';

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
  onEquipOrUnlockSkin,
  onUnlockSkinWithGems,
  onEquipOrUnlockGadget,
  onUpgradeGadget,
}) => {
  const [tab, setTab] = useState<GarageTab>('upgrades');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedVehicleCfg = VEHICLES[save.selectedVehicle];
  const activeSkinId = save.equippedSkins?.[save.selectedVehicle] ?? 'stock';
  const activeSkinCfg = VEHICLE_SKINS[activeSkinId];
  const vehicleUpgrades = save.upgrades[save.selectedVehicle];
  const effStats = computeEffectiveStats(
    save.selectedVehicle,
    vehicleUpgrades,
    save.equippedGadget,
    save.gadgetLevels
  );
  const { speedPct, torquePct, gripPct } = computeVehicleRatings(effStats);

  useEffect(() => {
    if (previewCanvasRef.current) {
      renderVehiclePreviewCanvas(
        previewCanvasRef.current,
        save.selectedVehicle,
        save.equippedGadget,
        activeSkinId
      );
    }
  }, [save.selectedVehicle, save.equippedGadget, activeSkinId, tab]);

  return (
    <StudioModalBackdrop ariaLabel="الكراج والترقيات" testId="garage-modal" accent="sky">
      <div className="carbon-panel racing-modal-enter relative flex h-[92dvh] max-h-[450px] w-full max-w-[880px] flex-col overflow-hidden rounded-2xl border border-sky-400/32 shadow-[0_24px_60px_rgba(0,0,0,0.78)] sm:max-h-[500px]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-l from-sky-400 via-cyan-200 to-amber-400"
          aria-hidden="true"
        />

        {/* Compact Top Bar: Currencies + 4 Racing Tabs + Close */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#090F18]/92 px-3 py-1.5 sm:px-4">
          <div className="flex items-center gap-1.5">
            <h2 className="anime-skew rounded-md border border-sky-400/55 bg-sky-500/18 px-2 py-0.5 font-display text-sm font-black text-white">
              <span className="anime-unskew block">الكراج</span>
            </h2>

            {/* Coins */}
            <div className="flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-black text-amber-300">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="font-mono-num" data-testid="garage-coins">
                {save.coins.toLocaleString()}
              </span>
            </div>

            {/* Gems + Quick Shop */}
            <div className="flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/12 py-0.5 pl-1 pr-2 text-[11px] font-black text-cyan-200">
              <span className="font-mono-num" data-testid="garage-gems">
                ♦ {save.gems.toLocaleString()}
              </span>
              <button
                type="button"
                data-testid="garage-gems-plus-btn"
                onClick={() => onOpenShop('gems')}
                aria-label="شراء جواهر"
                className="flex h-4 w-4 items-center justify-center rounded bg-cyan-400 text-[11px] font-black leading-none text-slate-950 active:scale-95"
              >
                +
              </button>
            </div>

            {/* Free Gem Ad Mini Chip */}
            <button
              type="button"
              data-testid="garage-free-gem-btn"
              disabled={adBusy || freeGemCooldownMs > 0}
              onClick={onWatchFreeGemAd}
              className={`hidden items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black transition-all active:scale-95 md:flex ${
                freeGemCooldownMs > 0
                  ? 'cursor-not-allowed border-white/10 text-slate-500'
                  : 'border-emerald-400/55 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              {freeGemCooldownMs > 0 ? (
                <span className="font-mono-num" dir="ltr">
                  {formatCooldownSeconds(freeGemCooldownMs)}
                </span>
              ) : (
                <span>+1 ♦ إعلان</span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              className="flex items-center gap-0.5 rounded-xl border border-white/12 bg-[#070B12] p-0.5"
              role="tablist"
            >
              {(
                [
                  ['upgrades', 'الترقيات'],
                  ['vehicles', 'المركبات'],
                  ['skins', 'الألوان'],
                  ['gadgets', 'المعدات'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-testid={`garage-tab-${id}`}
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`min-h-[26px] whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-black transition-all active:scale-95 sm:px-2.5 sm:text-[11px] ${
                    tab === id
                      ? 'bg-gradient-to-l from-sky-400 to-blue-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="garage-close-btn"
              onClick={onClose}
              aria-label="إغلاق الكراج"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/6 text-slate-200 transition-all hover:border-sky-400/60 hover:text-white active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Split-Screen Racing Showroom Body (ZERO full-page vertical scroll!) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-hidden p-2.5 sm:grid-cols-[208px_1fr] md:grid-cols-[232px_1fr]">
          {/* RIGHT PANE (RTL col 1): Spotlight Vehicle Stage + Stats + Launch CTA */}
          <aside className="carbon-subcard flex flex-col justify-between rounded-xl border border-sky-400/25 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.16),rgba(8,13,22,0.96)_72%)] p-2.5">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="truncate font-display text-sm font-black text-white">
                  {selectedVehicleCfg.name}
                </span>
                <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-black text-sky-200">
                  {activeSkinCfg.name}
                </span>
              </div>

              {/* Live Vehicle Canvas Stage */}
              <div className="my-1 flex items-center justify-center rounded-lg border border-white/8 bg-[#070C14]/70 px-1 py-0.5">
                <canvas
                  ref={previewCanvasRef}
                  className="h-[86px] w-full sm:h-[98px]"
                  aria-label={selectedVehicleCfg.name}
                />
              </div>

              {/* Signature Perk Micro Pill */}
              <div
                className="mb-2 flex items-center gap-1 rounded-md border px-2 py-0.5 text-[9px] font-black"
                style={{
                  borderColor: `${selectedVehicleCfg.perk.accentColor}55`,
                  backgroundColor: `${selectedVehicleCfg.perk.accentColor}18`,
                  color: selectedVehicleCfg.perk.accentColor,
                }}
              >
                <span>★</span>
                <span className="truncate">{selectedVehicleCfg.perk.name}</span>
              </div>

              {/* 3 Slim Stat Bars */}
              <div className="space-y-1.5">
                {(
                  [
                    ['السرعة', speedPct, 'from-amber-400 to-yellow-300'],
                    ['العزم', torquePct, 'from-orange-400 to-amber-300'],
                    ['الثبات', gripPct, 'from-emerald-400 to-teal-300'],
                  ] as const
                ).map(([label, pct, grad]) => (
                  <div key={label} className="flex items-center gap-1.5 text-[10px]">
                    <span className="w-10 shrink-0 font-bold text-slate-300">{label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full bg-gradient-to-l ${grad}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-7 text-left font-mono-num text-[9px] font-black text-slate-200">
                      {pct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Instant Launch CTA */}
            <button
              type="button"
              data-testid="garage-drive-btn"
              onClick={onDriveNow}
              className="btn-racing-primary mt-2 flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 font-display text-xs font-black text-slate-950 shadow-lg transition-all active:scale-95 sm:text-sm"
            >
              <span>انطلق للسباق</span>
              <span>◀</span>
            </button>
          </aside>

          {/* LEFT PANE (RTL col 2): Compact Horizontal / Grid Racing Cards */}
          <div className="modal-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            {/* TAB 1: UPGRADES (Compact 2/3-Column Racing Tiles) */}
            {tab === 'upgrades' && (
              <div className="grid h-full grid-cols-2 gap-2 sm:grid-cols-3">
                {UPGRADE_ORDER.map((key) => {
                  const meta = UPGRADE_META[key];
                  const accent = UPGRADE_ACCENTS[key];
                  const level = vehicleUpgrades[key];
                  const isMax = level >= MAX_UPGRADE_LEVEL;
                  const coinCost = getUpgradeCost(key, level);
                  const gemCost = getUpgradeGemCost(level);
                  const canCoins = !isMax && save.coins >= coinCost;
                  const canGems = !isMax && save.gems >= gemCost;

                  return (
                    <div
                      key={key}
                      data-testid={`upgrade-card-${key}`}
                      className={`carbon-subcard flex flex-col justify-between rounded-xl border p-2.5 ${accent.border}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-xs font-black text-white">
                            {meta.label}
                          </span>
                          <span
                            className="font-mono-num rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-black"
                            style={{ color: accent.color }}
                            dir="ltr"
                          >
                            {level}/{MAX_UPGRADE_LEVEL}
                          </span>
                        </div>

                        {/* Segmented 10-step level meter */}
                        <div className="mt-2 grid grid-cols-10 gap-0.5" dir="ltr">
                          {Array.from({ length: MAX_UPGRADE_LEVEL }).map((_, idx) => (
                            <span
                              key={idx}
                              className="h-1.5 rounded-[2px]"
                              style={{
                                backgroundColor: idx < level ? accent.color : 'rgba(51,65,85,0.75)',
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      {isMax ? (
                        <div className="mt-2.5 flex min-h-[30px] items-center justify-center rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-[11px] font-black text-emerald-300">
                          أقصى مستوى ★
                        </div>
                      ) : (
                        <div className="mt-2.5 flex items-center gap-1">
                          <button
                            type="button"
                            data-testid={`upgrade-btn-${key}`}
                            disabled={!canCoins}
                            onClick={() => onPurchaseUpgrade(save.selectedVehicle, key)}
                            className={`min-h-[30px] flex-1 rounded-lg px-2 py-1 font-mono-num text-[11px] font-black transition-all active:scale-95 ${
                              canCoins
                                ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 shadow'
                                : 'cursor-not-allowed bg-slate-800/85 text-slate-500'
                            }`}
                          >
                            {coinCost} عملة
                          </button>
                          <button
                            type="button"
                            data-testid={`upgrade-gem-btn-${key}`}
                            disabled={!canGems}
                            onClick={() => onPurchaseUpgradeWithGems(save.selectedVehicle, key)}
                            title="ترقية فورية بالجواهر"
                            className={`min-h-[30px] shrink-0 rounded-lg px-2 py-1 font-mono-num text-[10px] font-black transition-all active:scale-95 ${
                              canGems
                                ? 'border border-cyan-300/60 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                                : 'cursor-not-allowed border border-white/10 bg-slate-800/70 text-slate-500'
                            }`}
                          >
                            {gemCost}♦
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 2: VEHICLES (Horizontal Snap-Scrolling Car Cards) */}
            {tab === 'vehicles' && (
              <div className="modal-scroll flex h-full snap-x snap-mandatory items-center gap-2.5 overflow-x-auto pb-1">
                {VEHICLE_ORDER.map((vid) => {
                  const v = VEHICLES[vid];
                  const owned = save.unlockedVehicles.includes(vid);
                  const selected = save.selectedVehicle === vid;
                  const canCoins = !owned && !v.exclusiveTier && save.coins >= v.cost;
                  const canGems = !owned && v.exclusiveTier !== 'pro_bundle' && save.gems >= v.gemCost;
                  const vSkin = save.equippedSkins?.[vid] ?? 'stock';

                  return (
                    <div
                      key={vid}
                      data-testid={`vehicle-card-${vid}`}
                      onClick={() => {
                        if (owned) onSelectOrUnlockVehicle(vid);
                      }}
                      className={`carbon-subcard flex w-[178px] shrink-0 snap-center flex-col justify-between rounded-xl border p-2.5 transition-all ${
                        selected
                          ? 'border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.28)]'
                          : owned
                            ? 'cursor-pointer border-white/14 hover:border-sky-400/55'
                            : 'border-white/10'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-xs font-black text-white">
                            {v.name}
                          </span>
                          {v.exclusiveTier && (
                            <span className="rounded bg-amber-400 px-1 py-0.5 text-[8px] font-black text-slate-950">
                              PRO
                            </span>
                          )}
                        </div>

                        <div className="my-1.5 rounded-lg border border-white/8 bg-[#070C14]/80 px-1">
                          <MiniVehicleThumb vehicleId={vid} gadgetId={save.equippedGadget} skinId={vSkin} />
                        </div>

                        <div
                          className="truncate text-[10px] font-extrabold"
                          style={{ color: v.perk.accentColor }}
                        >
                          ★ {v.perk.name}
                        </div>
                      </div>

                      <div className="mt-2.5 space-y-1">
                        {owned ? (
                          <button
                            type="button"
                            data-testid={`select-vehicle-${vid}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectOrUnlockVehicle(vid);
                            }}
                            className={`min-h-[30px] w-full rounded-lg px-2 py-1 text-[11px] font-black transition-all active:scale-95 ${
                              selected
                                ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950'
                                : 'border border-white/15 bg-white/10 text-white hover:bg-white/18'
                            }`}
                          >
                            {selected ? 'مختارة ✓' : 'اختيار المركبة'}
                          </button>
                        ) : v.exclusiveTier === 'pro_bundle' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenShop('bundles');
                            }}
                            className="min-h-[30px] w-full rounded-lg bg-gradient-to-l from-amber-400 to-orange-400 px-2 py-1 text-[11px] font-black text-slate-950 active:scale-95"
                          >
                            حزمة المتجر ★
                          </button>
                        ) : (
                          <div className="flex gap-1">
                            {!v.exclusiveTier && (
                              <button
                                type="button"
                                data-testid={`buy-vehicle-${vid}`}
                                disabled={!canCoins}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectOrUnlockVehicle(vid);
                                }}
                                className={`min-h-[30px] flex-1 rounded-lg px-1.5 py-1 font-mono-num text-[10px] font-black active:scale-95 ${
                                  canCoins
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'cursor-not-allowed bg-slate-800 text-slate-500'
                                }`}
                              >
                                {v.cost}
                              </button>
                            )}
                            <button
                              type="button"
                              data-testid={`buy-vehicle-gems-${vid}`}
                              disabled={!canGems}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUnlockVehicleWithGems(vid);
                              }}
                              className={`min-h-[30px] flex-1 rounded-lg px-1.5 py-1 font-mono-num text-[10px] font-black active:scale-95 ${
                                canGems
                                  ? 'bg-cyan-400 text-slate-950'
                                  : 'cursor-not-allowed border border-white/10 bg-slate-800 text-slate-500'
                              }`}
                            >
                              {v.gemCost} ♦
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 3: PAINT & DECALS SKINS (NEW FEATURE #4!) */}
            {tab === 'skins' && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {VEHICLE_SKIN_ORDER.map((skinId) => {
                  const skin = VEHICLE_SKINS[skinId];
                  const owned = save.unlockedSkins.includes(skinId);
                  const equipped = activeSkinId === skinId;
                  const canCoins = !owned && save.coins >= skin.costCoins;
                  const canGems = !owned && skin.costGems > 0 && save.gems >= skin.costGems;
                  const swatchPrimary = skin.primaryColor ?? selectedVehicleCfg.primaryColor;
                  const swatchAccent = skin.accentColor ?? selectedVehicleCfg.accentColor;

                  return (
                    <div
                      key={skinId}
                      data-testid={`skin-card-${skinId}`}
                      onClick={() => {
                        if (owned) onEquipOrUnlockSkin(save.selectedVehicle, skinId);
                      }}
                      className={`carbon-subcard flex flex-col justify-between rounded-xl border p-2.5 transition-all ${
                        equipped
                          ? 'border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.28)]'
                          : owned
                            ? 'cursor-pointer border-white/14 hover:border-sky-400/55'
                            : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {/* Dual-Tone Metallic Paint Swatch */}
                        <div
                          className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-white/25 shadow-inner"
                          style={{
                            background: `linear-gradient(135deg, ${swatchPrimary} 0%, ${swatchPrimary} 56%, ${swatchAccent} 56%, ${swatchAccent} 100%)`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-display text-xs font-black text-white">
                            {skin.name}
                          </div>
                          <div className="text-[9px] font-bold text-slate-400">
                            {skin.decalLabel}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5">
                        {owned ? (
                          <button
                            type="button"
                            data-testid={`equip-skin-${skinId}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEquipOrUnlockSkin(save.selectedVehicle, skinId);
                            }}
                            className={`min-h-[28px] w-full rounded-lg px-2 py-1 text-[10px] font-black transition-all active:scale-95 ${
                              equipped
                                ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950'
                                : 'border border-white/14 bg-white/10 text-white hover:bg-white/18'
                            }`}
                          >
                            {equipped ? 'مُطبّق ✓' : 'تطبيق الطلاء'}
                          </button>
                        ) : (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              data-testid={`buy-skin-coins-${skinId}`}
                              disabled={!canCoins}
                              onClick={(e) => {
                                e.stopPropagation();
                                onEquipOrUnlockSkin(save.selectedVehicle, skinId);
                              }}
                              className={`min-h-[28px] flex-1 rounded-lg px-1.5 py-1 font-mono-num text-[10px] font-black active:scale-95 ${
                                canCoins
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'cursor-not-allowed bg-slate-800 text-slate-500'
                              }`}
                            >
                              {skin.costCoins}
                            </button>
                            <button
                              type="button"
                              data-testid={`buy-skin-gems-${skinId}`}
                              disabled={!canGems}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUnlockSkinWithGems(save.selectedVehicle, skinId);
                              }}
                              className={`min-h-[28px] shrink-0 rounded-lg px-2 py-1 font-mono-num text-[10px] font-black active:scale-95 ${
                                canGems
                                  ? 'bg-cyan-400 text-slate-950'
                                  : 'cursor-not-allowed border border-white/10 bg-slate-800 text-slate-500'
                              }`}
                            >
                              {skin.costGems}♦
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 4: GADGETS (3 Side-by-Side Racing Equipment Cards) */}
            {tab === 'gadgets' && (
              <div className="grid h-full grid-cols-1 gap-2 sm:grid-cols-3">
                {GADGET_ORDER.map((gid) => {
                  const g = GADGETS[gid];
                  const owned = save.unlockedGadgets.includes(gid);
                  const equipped = save.equippedGadget === gid;
                  const level = save.gadgetLevels[gid] ?? 1;
                  const isMax = level >= g.maxLevel;
                  const upgCost = getGadgetUpgradeCost(gid, level);
                  const canUnlock = !owned && save.coins >= g.unlockCost;
                  const canUpgrade = owned && !isMax && save.coins >= upgCost;

                  return (
                    <div
                      key={gid}
                      data-testid={`gadget-card-${gid}`}
                      className={`carbon-subcard flex flex-col justify-between rounded-xl border p-3 ${
                        equipped
                          ? 'border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.22)]'
                          : 'border-white/12'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-sm font-black text-white">
                            {g.name}
                          </span>
                          <span
                            className="font-mono-num rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-black"
                            style={{ color: g.accentColor }}
                            dir="ltr"
                          >
                            Lv.{level}/{g.maxLevel}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-3 text-[10px] leading-relaxed text-slate-300">
                          {g.description}
                        </p>
                      </div>

                      <div className="mt-3 space-y-1.5">
                        {owned ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onEquipOrUnlockGadget(gid)}
                              className={`min-h-[30px] w-full rounded-lg px-2 py-1 text-[11px] font-black active:scale-95 ${
                                equipped
                                  ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950'
                                  : 'border border-white/15 bg-white/10 text-white hover:bg-white/18'
                              }`}
                            >
                              {equipped ? 'مجهّز ✓' : 'تجهيز الأداة'}
                            </button>
                            {!isMax && (
                              <button
                                type="button"
                                disabled={!canUpgrade}
                                onClick={() => onUpgradeGadget(gid)}
                                className={`min-h-[28px] w-full rounded-lg px-2 py-1 font-mono-num text-[10px] font-black active:scale-95 ${
                                  canUpgrade
                                    ? 'border border-sky-400/55 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                                    : 'cursor-not-allowed bg-slate-800/80 text-slate-500'
                                }`}
                              >
                                ترقية · {upgCost} عملة
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={!canUnlock}
                            onClick={() => onEquipOrUnlockGadget(gid)}
                            className={`min-h-[32px] w-full rounded-lg px-2 py-1 font-mono-num text-[11px] font-black active:scale-95 ${
                              canUnlock
                                ? 'bg-amber-400 text-slate-950'
                                : 'cursor-not-allowed bg-slate-800 text-slate-500'
                            }`}
                          >
                            فتح · {g.unlockCost} عملة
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
