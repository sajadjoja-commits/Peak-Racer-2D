import { hasRemoveAds } from './purchases';

export const UNITY_ADS_CONFIG = {
  androidGameId: '800565711',
  placements: {
    rewarded: 'BP_Rewarded_Android',
    interstitial: 'BP_Interstitial_Android',
  },
  testMode: true,
  interstitialEveryRuns: 3,
  freeGemCooldownMs: 60_000,
  mockDurationMs: 2_000,
} as const;

export type AdPlacementKind = 'rewarded' | 'interstitial';

export interface AdShowResult {
  shown: boolean;
  rewarded: boolean;
  mode: 'native' | 'mock' | 'skipped';
  placementId: string;
}

export interface MockAdOverlayState {
  active: boolean;
  kind: AdPlacementKind;
  placementId: string;
  gameId: string;
  testMode: boolean;
  label: string;
  durationMs: number;
  startedAt: number;
}

interface NativeUnityAdsPlugin {
  initialize?: (options: {
    gameId: string;
    testMode: boolean;
  }) => Promise<unknown> | void;
  load?: (options: { placementId: string }) => Promise<unknown> | void;
  loadAd?: (options: { placementId: string }) => Promise<unknown> | void;
  show?: (options: { placementId: string }) => Promise<{ rewarded?: boolean; state?: string } | void> | void;
  showAd?: (options: { placementId: string }) => Promise<{ rewarded?: boolean; state?: string } | void> | void;
}

interface CapacitorBridgeWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      UnityAds?: NativeUnityAdsPlugin;
      CapacitorUnityAds?: NativeUnityAdsPlugin;
    };
  };
  UnityAds?: NativeUnityAdsPlugin;
}

const FREE_GEM_COOLDOWN_KEY = 'peak_racer_free_gem_ad_ts_v1';
const RUN_COUNTER_KEY = 'peak_racer_ad_run_count_v1';

type MockAdListener = (state: MockAdOverlayState | null) => void;

const mockListeners = new Set<MockAdListener>();
let currentMockAd: MockAdOverlayState | null = null;
let activeAdPromise: Promise<AdShowResult> | null = null;
let initializedNative = false;
let memoryRunCounter = 0;

/** Pure helper: returns true strictly on every Nth finished run or crash (default: 3), unless remove_ads is owned. */
export function shouldTriggerInterstitial(
  completedRunsCount: number,
  interval: number = UNITY_ADS_CONFIG.interstitialEveryRuns,
  removeAdsOwned = false
): boolean {
  if (removeAdsOwned) return false;
  if (completedRunsCount <= 0 || interval <= 0) return false;
  return completedRunsCount % interval === 0;
}

/** Pure helper: computes remaining cooldown milliseconds for the optional free-gem rewarded ad. */
export function getFreeGemCooldownRemainingMs(
  lastClaimTimestampMs: number,
  nowMs: number = Date.now(),
  cooldownMs: number = UNITY_ADS_CONFIG.freeGemCooldownMs
): number {
  if (!Number.isFinite(lastClaimTimestampMs) || lastClaimTimestampMs <= 0) return 0;
  const elapsed = Math.max(0, nowMs - lastClaimTimestampMs);
  return Math.max(0, cooldownMs - elapsed);
}

/** Pure helper: formats remaining cooldown milliseconds into a crisp short countdown string. */
export function formatCooldownSeconds(remainingMs: number): string {
  const secs = Math.max(0, Math.ceil(remainingMs / 1000));
  return `${secs}s`;
}

function getNativeUnityAdsPlugin(): NativeUnityAdsPlugin | null {
  if (typeof window === 'undefined') return null;
  const win = window as CapacitorBridgeWindow;
  const isNative = Boolean(win.Capacitor?.isNativePlatform?.());
  if (!isNative) return null;
  return (
    win.Capacitor?.Plugins?.UnityAds ??
    win.Capacitor?.Plugins?.CapacitorUnityAds ??
    win.UnityAds ??
    null
  );
}

export function isNativeAndroidRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as CapacitorBridgeWindow;
  return Boolean(win.Capacitor?.isNativePlatform?.());
}

export function getLastFreeGemAdClaimTime(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(FREE_GEM_COOLDOWN_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function markFreeGemAdClaimed(nowMs: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FREE_GEM_COOLDOWN_KEY, String(nowMs));
  } catch {
    // Ignore restricted storage environments
  }
}

function incrementFinishedRunCount(): number {
  memoryRunCounter += 1;
  if (typeof window !== 'undefined') {
    try {
      const prev = Number(window.sessionStorage.getItem(RUN_COUNTER_KEY) || '0');
      const next = (Number.isFinite(prev) ? prev : 0) + 1;
      memoryRunCounter = next;
      window.sessionStorage.setItem(RUN_COUNTER_KEY, String(next));
      return next;
    } catch {
      return memoryRunCounter;
    }
  }
  return memoryRunCounter;
}

function emitMockAdState(next: MockAdOverlayState | null): void {
  currentMockAd = next;
  for (const listener of mockListeners) {
    listener(next);
  }
}

export function subscribeMockAdState(listener: MockAdListener): () => void {
  mockListeners.add(listener);
  listener(currentMockAd);
  return () => {
    mockListeners.delete(listener);
  };
}

export function isAdOverlayActive(): boolean {
  return currentMockAd !== null || activeAdPromise !== null;
}

/**
 * Safely initializes Unity Ads on Capacitor Android runtime and preloads placements.
 * No-ops gracefully in web browsers.
 */
export async function initializeUnityAds(): Promise<void> {
  if (initializedNative) return;
  const plugin = getNativeUnityAdsPlugin();
  if (!plugin) return;

  try {
    await plugin.initialize?.({
      gameId: UNITY_ADS_CONFIG.androidGameId,
      testMode: UNITY_ADS_CONFIG.testMode,
    });
    initializedNative = true;

    const loadFn = plugin.load ?? plugin.loadAd;
    await Promise.allSettled([
      Promise.resolve(loadFn?.call(plugin, { placementId: UNITY_ADS_CONFIG.placements.rewarded })),
      Promise.resolve(loadFn?.call(plugin, { placementId: UNITY_ADS_CONFIG.placements.interstitial })),
    ]);
  } catch {
    // Never crash game boot if native ad SDK fails to initialize
  }
}

async function runNativePlacement(
  kind: AdPlacementKind,
  placementId: string
): Promise<AdShowResult | null> {
  const plugin = getNativeUnityAdsPlugin();
  if (!plugin) return null;

  try {
    if (!initializedNative) {
      await initializeUnityAds();
    }
    const loadFn = plugin.load ?? plugin.loadAd;
    const showFn = plugin.show ?? plugin.showAd;
    if (!showFn) return null;

    if (loadFn) {
      await loadFn.call(plugin, { placementId });
    }
    const res = await showFn.call(plugin, { placementId });
    const rewarded =
      kind === 'rewarded'
        ? res && typeof res === 'object' && 'rewarded' in res
          ? Boolean(res.rewarded)
          : res && typeof res === 'object' && 'state' in res
            ? String(res.state).toUpperCase() === 'COMPLETED'
            : true
        : false;

    // Preload next placement quietly in the background
    if (loadFn) {
      Promise.resolve(loadFn.call(plugin, { placementId })).catch(() => {});
    }

    return {
      shown: true,
      rewarded,
      mode: 'native',
      placementId,
    };
  } catch {
    return {
      shown: false,
      rewarded: false,
      mode: 'skipped',
      placementId,
    };
  }
}

function runMockAdOverlay(
  kind: AdPlacementKind,
  placementId: string,
  label: string
): Promise<AdShowResult> {
  return new Promise((resolve) => {
    const durationMs = UNITY_ADS_CONFIG.mockDurationMs;
    emitMockAdState({
      active: true,
      kind,
      placementId,
      gameId: UNITY_ADS_CONFIG.androidGameId,
      testMode: UNITY_ADS_CONFIG.testMode,
      label,
      durationMs,
      startedAt: Date.now(),
    });

    const timer =
      typeof window !== 'undefined' ? window.setTimeout : setTimeout;
    timer(() => {
      emitMockAdState(null);
      resolve({
        shown: true,
        rewarded: kind === 'rewarded',
        mode: 'mock',
        placementId,
      });
    }, durationMs);
  });
}

/**
 * Loads and shows the Rewarded Video placement (`BP_Rewarded_Android`).
 * Uses Unity Ads native bridge on Capacitor Android, or a 2-second mock overlay on web preview.
 */
export function showRewardedAd(label = 'جاري عرض إعلان المكافأة...'): Promise<AdShowResult> {
  const placementId = UNITY_ADS_CONFIG.placements.rewarded;
  if (activeAdPromise) {
    return Promise.resolve({ shown: false, rewarded: false, mode: 'skipped', placementId });
  }

  const run = (async (): Promise<AdShowResult> => {
    if (isNativeAndroidRuntime()) {
      const nativeRes = await runNativePlacement('rewarded', placementId);
      if (nativeRes) return nativeRes;
    }
    return runMockAdOverlay('rewarded', placementId, label);
  })();

  activeAdPromise = run.finally(() => {
    activeAdPromise = null;
  });
  return activeAdPromise;
}

/**
 * Loads and shows the Interstitial placement (`BP_Interstitial_Android`).
 * Automatically skipped when `remove_ads` is owned (Rewarded ads remain available).
 */
export function showInterstitialAd(): Promise<AdShowResult> {
  const placementId = UNITY_ADS_CONFIG.placements.interstitial;
  if (hasRemoveAds()) {
    return Promise.resolve({ shown: false, rewarded: false, mode: 'skipped', placementId });
  }
  if (activeAdPromise) {
    return Promise.resolve({ shown: false, rewarded: false, mode: 'skipped', placementId });
  }

  const run = (async (): Promise<AdShowResult> => {
    if (isNativeAndroidRuntime()) {
      const nativeRes = await runNativePlacement('interstitial', placementId);
      if (nativeRes) return nativeRes;
    }
    return runMockAdOverlay('interstitial', placementId, 'فاصل إعلاني قصير');
  })();

  activeAdPromise = run.finally(() => {
    activeAdPromise = null;
  });
  return activeAdPromise;
}

/**
 * Call once at the end of each finished run or crash (never mid-race).
 * Triggers `BP_Interstitial_Android` cleanly on every 3rd completed run unless `remove_ads` is owned.
 */
export function recordRunEndAndMaybeShowInterstitial(): Promise<AdShowResult | null> {
  if (hasRemoveAds()) {
    return Promise.resolve(null);
  }
  const count = incrementFinishedRunCount();
  if (!shouldTriggerInterstitial(count, UNITY_ADS_CONFIG.interstitialEveryRuns, false)) {
    return Promise.resolve(null);
  }
  return showInterstitialAd();
}
