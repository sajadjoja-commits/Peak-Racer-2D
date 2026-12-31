import { Capacitor, registerPlugin } from '@capacitor/core';
import { hasRemoveAds } from './purchases';

export const UNITY_ADS_CONFIG = {
  androidGameId: '800565711',
  placements: {
    rewarded: 'BP_Rewarded_Android',
    interstitial: 'BP_Interstitial_Android',
  },
  testMode: false,
  interstitialEveryRuns: 4,
  interstitialCooldownMs: 120_000,
  freeGemCooldownMs: 60_000,
  mockDurationMs: 2_000,
} as const;

export type AdPlacementKind = 'rewarded' | 'interstitial';

export interface AdShowResult {
  shown: boolean;
  rewarded: boolean;
  mode: 'native' | 'mock' | 'skipped';
  placementId: string;
  error?: string;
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
  }) => Promise<{ initialized?: boolean }> | void;
  load?: (options: { placementId: string }) => Promise<{ loaded?: boolean }> | void;
  loadAd?: (options: { placementId: string }) => Promise<unknown> | void;
  show?: (options: {
    placementId: string;
  }) => Promise<{ shown?: boolean; rewarded?: boolean; state?: string } | void> | void;
  showAd?: (options: {
    placementId: string;
  }) => Promise<{ shown?: boolean; rewarded?: boolean; state?: string } | void> | void;
  getStatus?: () => Promise<{ initialized?: boolean; supported?: boolean; version?: string }>;
}

interface CapacitorBridgeWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    isPluginAvailable?: (name: string) => boolean;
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
const LAST_AD_SHOWN_KEY = 'peak_racer_last_ad_shown_ts_v1';

// Official Capacitor 8 plugin proxy (automatically binds to UnityAdsPlugin.java on Android)
let registeredCapacitorUnityAds: NativeUnityAdsPlugin | null = null;
try {
  registeredCapacitorUnityAds = registerPlugin<NativeUnityAdsPlugin>('UnityAds');
} catch {
  registeredCapacitorUnityAds = null;
}

type MockAdListener = (state: MockAdOverlayState | null) => void;

const mockListeners = new Set<MockAdListener>();
let currentMockAd: MockAdOverlayState | null = null;
let activeAdPromise: Promise<AdShowResult> | null = null;
let initializedNative = false;
let memoryRunCounter = 0;
let lastAdError: string | null = null;
const loadedNativePlacements = new Set<string>();

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return 'Unknown Unity Ads error';
  }
}

export function getLastAdError(): string | null {
  return lastAdError;
}

/** Formats a clear user-facing Arabic error message, appending the exact Unity diagnostic code while in Test Mode. */
export function formatAdDiagnosticToast(error?: string): string {
  const base = 'تعذّر عرض الإعلان حالياً';
  if (!error) return `${base}، تحقق من الاتصال وحاول مجدداً.`;
  if (!UNITY_ADS_CONFIG.testMode) return `${base}، حاول مرة أخرى بعد قليل.`;
  const clean = error.replace(/\s+/g, ' ').trim();
  const shortDetail = clean.length > 90 ? `${clean.slice(0, 87)}...` : clean;
  return `${base} [${shortDetail}]`;
}

export interface UnityAdsStatusSnapshot {
  isNative: boolean;
  initialized: boolean;
  version: string | null;
  gameId: string;
  rewardedPlacement: string;
  interstitialPlacement: string;
  testMode: boolean;
  lastError: string | null;
}

export async function getNativeUnityAdsStatus(): Promise<UnityAdsStatusSnapshot> {
  const base: UnityAdsStatusSnapshot = {
    isNative: isNativeAndroidRuntime(),
    initialized: initializedNative,
    version: null,
    gameId: UNITY_ADS_CONFIG.androidGameId,
    rewardedPlacement: UNITY_ADS_CONFIG.placements.rewarded,
    interstitialPlacement: UNITY_ADS_CONFIG.placements.interstitial,
    testMode: UNITY_ADS_CONFIG.testMode,
    lastError: lastAdError,
  };
  const plugin = getNativeUnityAdsPlugin();
  if (!plugin?.getStatus) return base;
  try {
    const res = await plugin.getStatus();
    return {
      ...base,
      initialized: Boolean(res?.initialized ?? initializedNative),
      version: res?.version ?? null,
    };
  } catch (err) {
    return {
      ...base,
      lastError: formatError(err),
    };
  }
}

/** Pure helper: returns true only on every Nth completed run (default: 4) AND after cooldown elapsed, unless remove_ads is owned. */
export function shouldTriggerInterstitial(
  completedRunsCount: number,
  interval: number = UNITY_ADS_CONFIG.interstitialEveryRuns,
  removeAdsOwned = false,
  lastAdShownMs = 0,
  nowMs: number = Date.now(),
  cooldownMs: number = UNITY_ADS_CONFIG.interstitialCooldownMs
): boolean {
  if (removeAdsOwned) return false;
  if (completedRunsCount <= 0 || interval <= 0) return false;
  if (lastAdShownMs > 0 && nowMs - lastAdShownMs < cooldownMs) return false;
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

export function isNativeAndroidRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor?.isNativePlatform?.()) return true;
  } catch {
    // Fallback to global bridge detection
  }
  const win = window as CapacitorBridgeWindow;
  return Boolean(win.Capacitor?.isNativePlatform?.());
}

function getNativeUnityAdsPlugin(): NativeUnityAdsPlugin | null {
  if (!isNativeAndroidRuntime()) return null;

  try {
    if (Capacitor?.isPluginAvailable?.('UnityAds') && registeredCapacitorUnityAds) {
      return registeredCapacitorUnityAds;
    }
  } catch {
    // Fallback to window.Capacitor.Plugins
  }

  const win = window as CapacitorBridgeWindow;
  const fallback =
    win.Capacitor?.Plugins?.UnityAds ??
    win.Capacitor?.Plugins?.CapacitorUnityAds ??
    win.UnityAds ??
    registeredCapacitorUnityAds ??
    null;

  if (!fallback) {
    console.warn(
      '[UnityAds] Running on native Android runtime, but UnityAds Capacitor plugin is not registered.'
    );
  }
  return fallback;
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
 * Logs explicit diagnostic errors if initialization or preload fails.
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
    lastAdError = null;

    const loadFn = plugin.load ?? plugin.loadAd;
    const placements = [
      UNITY_ADS_CONFIG.placements.rewarded,
      UNITY_ADS_CONFIG.placements.interstitial,
    ];
    const preloadResults = await Promise.allSettled(
      placements.map(async (placementId) => {
        await Promise.resolve(loadFn?.call(plugin, { placementId }));
        loadedNativePlacements.add(placementId);
      })
    );
    for (const res of preloadResults) {
      if (res.status === 'rejected') {
        const msg = formatError(res.reason);
        lastAdError = msg;
        console.warn('[UnityAds] Placement preload failed:', msg);
      }
    }
  } catch (err) {
    const msg = formatError(err);
    lastAdError = msg;
    console.error('[UnityAds] Initialization failed:', msg);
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
      if (!initializedNative && lastAdError) {
        return { shown: false, rewarded: false, mode: 'native', placementId, error: lastAdError };
      }
    }
    const loadFn = plugin.load ?? plugin.loadAd;
    const showFn = plugin.show ?? plugin.showAd;
    if (!showFn) {
      const msg = 'UnityAds native plugin is missing show() method';
      lastAdError = msg;
      console.error('[UnityAds]', msg);
      return { shown: false, rewarded: false, mode: 'native', placementId, error: msg };
    }

    if (loadFn && !loadedNativePlacements.has(placementId)) {
      await loadFn.call(plugin, { placementId });
      loadedNativePlacements.add(placementId);
    }

    loadedNativePlacements.delete(placementId);
    const res = await showFn.call(plugin, { placementId });
    const rewarded =
      kind === 'rewarded'
        ? res && typeof res === 'object' && 'rewarded' in res
          ? Boolean(res.rewarded)
          : res && typeof res === 'object' && 'state' in res
            ? String(res.state).toUpperCase() === 'COMPLETED'
            : true
        : false;

    lastAdError = null;

    // Preload next placement quietly in the background
    if (loadFn) {
      Promise.resolve(loadFn.call(plugin, { placementId }))
        .then(() => {
          loadedNativePlacements.add(placementId);
        })
        .catch((preloadErr) => {
          console.warn('[UnityAds] Background preload failed for', placementId, formatError(preloadErr));
        });
    }

    return {
      shown: true,
      rewarded,
      mode: 'native',
      placementId,
    };
  } catch (err) {
    loadedNativePlacements.delete(placementId);
    const msg = formatError(err);
    lastAdError = msg;
    console.error(`[UnityAds] Failed to load/show ${kind} (${placementId}):`, msg);
    return {
      shown: false,
      rewarded: false,
      mode: 'native',
      placementId,
      error: msg,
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

    const timer = typeof window !== 'undefined' ? window.setTimeout : setTimeout;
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

let memoryLastAdShownMs = 0;

function getLastAdShownTimestamp(): number {
  if (typeof window !== 'undefined') {
    try {
      const raw = Number(window.sessionStorage.getItem(LAST_AD_SHOWN_KEY) || '0');
      if (Number.isFinite(raw) && raw > memoryLastAdShownMs) {
        memoryLastAdShownMs = raw;
      }
    } catch {
      // ignore
    }
  }
  return memoryLastAdShownMs;
}

function markAdShownNow(nowMs: number = Date.now()): void {
  memoryLastAdShownMs = nowMs;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(LAST_AD_SHOWN_KEY, String(nowMs));
    } catch {
      // ignore
    }
  }
}

/**
 * Loads and shows the Rewarded Video placement (`BP_Rewarded_Android`).
 * Uses native UnityAdsPlugin on Capacitor Android, or a 2-second mock preview on web browsers.
 */
export function showRewardedAd(label = 'جاري عرض إعلان المكافأة...'): Promise<AdShowResult> {
  const placementId = UNITY_ADS_CONFIG.placements.rewarded;
  if (activeAdPromise) {
    return Promise.resolve({ shown: false, rewarded: false, mode: 'skipped', placementId });
  }

  const run = (async (): Promise<AdShowResult> => {
    if (isNativeAndroidRuntime()) {
      const nativeRes = await runNativePlacement('rewarded', placementId);
      if (nativeRes) {
        if (nativeRes.shown) markAdShownNow();
        return nativeRes;
      }
      const msg = 'UnityAds native plugin unavailable on Android runtime';
      lastAdError = msg;
      console.error('[UnityAds]', msg);
      return { shown: false, rewarded: false, mode: 'skipped', placementId, error: msg };
    }
    const res = await runMockAdOverlay('rewarded', placementId, label);
    if (res.shown) markAdShownNow();
    return res;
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
      if (nativeRes) {
        if (nativeRes.shown) markAdShownNow();
        return nativeRes;
      }
      const msg = 'UnityAds native plugin unavailable on Android runtime';
      lastAdError = msg;
      console.error('[UnityAds]', msg);
      return { shown: false, rewarded: false, mode: 'skipped', placementId, error: msg };
    }
    const res = await runMockAdOverlay('interstitial', placementId, 'فاصل إعلاني قصير');
    if (res.shown) markAdShownNow();
    return res;
  })();

  activeAdPromise = run.finally(() => {
    activeAdPromise = null;
  });
  return activeAdPromise;
}

/**
 * Call ONLY when transitioning out of a finished run (Play Again / Main Menu — never abruptly on crash).
 * Triggers `BP_Interstitial_Android` on every 4th finished run AND only if >= 2 minutes elapsed
 * since the last interstitial or rewarded ad, unless `remove_ads` is owned.
 */
export function recordRunEndAndMaybeShowInterstitial(): Promise<AdShowResult | null> {
  if (hasRemoveAds()) {
    return Promise.resolve(null);
  }
  const count = incrementFinishedRunCount();
  const lastShown = getLastAdShownTimestamp();
  if (
    !shouldTriggerInterstitial(
      count,
      UNITY_ADS_CONFIG.interstitialEveryRuns,
      false,
      lastShown,
      Date.now(),
      UNITY_ADS_CONFIG.interstitialCooldownMs
    )
  ) {
    return Promise.resolve(null);
  }
  return showInterstitialAd();
}
