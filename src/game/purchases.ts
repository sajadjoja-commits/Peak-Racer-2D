import { Capacitor, registerPlugin } from '@capacitor/core';
import type { SaveData, VehicleId } from './types';

export type PurchaseProductId =
  | 'gems_pack_small'
  | 'gems_pack_medium'
  | 'gems_pack_large'
  | 'remove_ads'
  | 'pro_bundle_car';

export type PurchaseCategory = 'gems' | 'bundles' | 'perks';

export interface StoreProduct {
  id: PurchaseProductId;
  category: PurchaseCategory;
  title: string;
  subtitle: string;
  priceDisplay: string;
  priceUsd: number;
  consumable: boolean;
  gemsAwarded: number;
  unlockVehicleId?: VehicleId;
  removesInterstitialAds?: boolean;
  badgeText?: string;
  badgeTone?: 'amber' | 'emerald' | 'cyan';
}

export const STORE_PRODUCTS: Record<PurchaseProductId, StoreProduct> = {
  gems_pack_small: {
    id: 'gems_pack_small',
    category: 'gems',
    title: 'حزمة الجواهر الصغيرة',
    subtitle: 'مثالية للإنعاش السريع والترقيات الأولية',
    priceDisplay: '$0.99',
    priceUsd: 0.99,
    consumable: true,
    gemsAwarded: 50,
  },
  gems_pack_medium: {
    id: 'gems_pack_medium',
    category: 'gems',
    title: 'حزمة الجواهر المتوسطة',
    subtitle: 'رصيد قوي لفتح المركبات وتطوير قدراتك',
    priceDisplay: '$2.49',
    priceUsd: 2.49,
    consumable: true,
    gemsAwarded: 150,
    badgeText: 'الأكثر طلباً',
    badgeTone: 'amber',
  },
  gems_pack_large: {
    id: 'gems_pack_large',
    category: 'gems',
    title: 'خزنة الجواهر الكبرى',
    subtitle: 'أكبر كمية جواهر لفتح صاروخ القمم وتطوير الكراج بالكامل',
    priceDisplay: '$4.99',
    priceUsd: 4.99,
    consumable: true,
    gemsAwarded: 400,
    badgeText: 'أفضل قيمة',
    badgeTone: 'emerald',
  },
  remove_ads: {
    id: 'remove_ads',
    category: 'perks',
    title: 'إزالة الإعلانات البينية للأبد',
    subtitle: 'سباقات متواصلة بلا إعلانات بينية، مع بقاء إعلانات المكافآت الاختيارية متاحة وقتما تشاء.',
    priceDisplay: '$1.99',
    priceUsd: 1.99,
    consumable: false,
    gemsAwarded: 0,
    removesInterstitialAds: true,
    badgeText: 'للأبد',
    badgeTone: 'cyan',
  },
  pro_bundle_car: {
    id: 'pro_bundle_car',
    category: 'bundles',
    title: 'حزمة الوحش الصحراوي PRO + 100 جوهرة',
    subtitle: 'افتح مركبة الوحش الصحراوي PRO المطوّرة بالكامل + 100 جوهرة نادرة فوراً.',
    priceDisplay: '$3.99',
    priceUsd: 3.99,
    consumable: false,
    gemsAwarded: 100,
    unlockVehicleId: 'desert_beast',
    badgeText: 'حصري PRO',
    badgeTone: 'amber',
  },
};

export const GEMS_PACK_ORDER: PurchaseProductId[] = [
  'gems_pack_small',
  'gems_pack_medium',
  'gems_pack_large',
];

export const BILLING_CONFIG = {
  provider: 'revenuecat_google_play',
  entitlementsStorageKey: 'peak_racer_entitlements_v1',
  removeAdsStorageKey: 'peak_racer_remove_ads_v1',
  mockPurchaseDurationMs: 1000,
} as const;

export interface PurchaseResult {
  success: boolean;
  productId: PurchaseProductId;
  mode: 'native' | 'mock' | 'already_owned' | 'cancelled' | 'error';
  transactionId?: string;
  message: string;
}

export interface RestoreResult {
  success: boolean;
  restoredProducts: PurchaseProductId[];
  mode: 'native' | 'mock';
}

interface NativeRevenueCatPlugin {
  configure?: (options: { apiKey?: string; appUserID?: string }) => Promise<unknown> | void;
  getOfferings?: () => Promise<unknown>;
  purchaseStoreProduct?: (options: {
    productIdentifier: string;
  }) => Promise<{ customerInfo?: { entitlements?: { active?: Record<string, unknown> } }; transaction?: { transactionIdentifier?: string } }>;
  purchaseProduct?: (options: {
    productId: string;
  }) => Promise<{ purchased?: boolean; transactionId?: string }>;
  restorePurchases?: () => Promise<{
    customerInfo?: {
      allPurchasedProductIdentifiers?: string[];
      entitlements?: { active?: Record<string, unknown> };
    };
    productIds?: string[];
  }>;
}

interface CapacitorBillingWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      Purchases?: NativeRevenueCatPlugin;
      RevenueCat?: NativeRevenueCatPlugin;
      GooglePlayBilling?: NativeRevenueCatPlugin;
    };
  };
  Purchases?: NativeRevenueCatPlugin;
}

let registeredPlayBilling: NativeRevenueCatPlugin | null = null;
try {
  registeredPlayBilling = registerPlugin<NativeRevenueCatPlugin>('GooglePlayBilling');
} catch {
  registeredPlayBilling = null;
}

let billingInitialized = false;
let activePurchasePromise: Promise<PurchaseResult> | null = null;

function isValidProductId(id: string): id is PurchaseProductId {
  return id in STORE_PRODUCTS;
}

export function isNativeBillingRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor?.isNativePlatform?.()) return true;
  } catch {
    // fallback
  }
  const win = window as CapacitorBillingWindow;
  return Boolean(win.Capacitor?.isNativePlatform?.());
}

function getNativeBillingPlugin(): NativeRevenueCatPlugin | null {
  if (!isNativeBillingRuntime()) return null;
  try {
    if (Capacitor?.isPluginAvailable?.('GooglePlayBilling') && registeredPlayBilling) {
      return registeredPlayBilling;
    }
  } catch {
    // fallback
  }
  const win = window as CapacitorBillingWindow;
  return (
    win.Capacitor?.Plugins?.GooglePlayBilling ??
    win.Capacitor?.Plugins?.Purchases ??
    win.Capacitor?.Plugins?.RevenueCat ??
    win.Purchases ??
    registeredPlayBilling ??
    null
  );
}

/** Reads non-consumable owned product IDs persisted in localStorage. */
export function getOwnedProducts(): PurchaseProductId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BILLING_CONFIG.entitlementsStorageKey);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(parsed)
      ? parsed.filter((id): id is PurchaseProductId => typeof id === 'string' && isValidProductId(id))
      : [];
    if (
      window.localStorage.getItem(BILLING_CONFIG.removeAdsStorageKey) === '1' &&
      !list.includes('remove_ads')
    ) {
      list.push('remove_ads');
    }
    return Array.from(new Set(list));
  } catch {
    return [];
  }
}

export function isProductOwned(productId: PurchaseProductId): boolean {
  return getOwnedProducts().includes(productId);
}

/** Fast check used by `ads.ts` to skip interstitial ads permanently once `remove_ads` is owned. */
export function hasRemoveAds(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(BILLING_CONFIG.removeAdsStorageKey) === '1') {
      return true;
    }
    return getOwnedProducts().includes('remove_ads');
  } catch {
    return false;
  }
}

export function persistOwnedProduct(productId: PurchaseProductId): void {
  if (typeof window === 'undefined') return;
  const product = STORE_PRODUCTS[productId];
  if (!product || product.consumable) return;
  try {
    const current = getOwnedProducts();
    if (!current.includes(productId)) {
      current.push(productId);
    }
    window.localStorage.setItem(BILLING_CONFIG.entitlementsStorageKey, JSON.stringify(current));
    if (productId === 'remove_ads') {
      window.localStorage.setItem(BILLING_CONFIG.removeAdsStorageKey, '1');
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Pure reward applier so billing entitlements cleanly update SaveData without side effects.
 */
export function applyPurchaseRewardToSave(
  save: SaveData,
  productId: PurchaseProductId
): { save: SaveData; confirmationMessage: string } {
  const product = STORE_PRODUCTS[productId];
  let nextSave: SaveData = {
    ...save,
    gems: save.gems + product.gemsAwarded,
  };

  if (product.removesInterstitialAds) {
    nextSave = {
      ...nextSave,
      removeAdsOwned: true,
    };
  }

  if (product.unlockVehicleId) {
    const vid = product.unlockVehicleId;
    const unlockedVehicles = nextSave.unlockedVehicles.includes(vid)
      ? nextSave.unlockedVehicles
      : [...nextSave.unlockedVehicles, vid];

    // Equip the Pro Bundle vehicle with pre-tuned Level 8 upgrades so it feels truly PRO
    const currentUpgrades = nextSave.upgrades[vid] ?? {
      engine: 1,
      suspension: 1,
      tires: 1,
      fuel: 1,
      awd: 1,
    };
    const proUpgrades = {
      engine: Math.max(currentUpgrades.engine, 8),
      suspension: Math.max(currentUpgrades.suspension, 8),
      tires: Math.max(currentUpgrades.tires, 8),
      fuel: Math.max(currentUpgrades.fuel, 8),
      awd: Math.max(currentUpgrades.awd, 8),
    };

    nextSave = {
      ...nextSave,
      selectedVehicle: vid,
      unlockedVehicles,
      upgrades: {
        ...nextSave.upgrades,
        [vid]: proUpgrades,
      },
    };
  }

  let confirmationMessage = 'تمت عملية الشراء بنجاح!';
  if (productId === 'remove_ads') {
    confirmationMessage = 'تم تفعيل إزالة الإعلانات البينية للأبد!';
  } else if (productId === 'pro_bundle_car') {
    confirmationMessage = 'تم فتح الوحش الصحراوي PRO + 100 جوهرة!';
  } else if (product.gemsAwarded > 0) {
    confirmationMessage = `تمت إضافة ${product.gemsAwarded} جوهرة إلى رصيدك بنجاح!`;
  }

  return { save: nextSave, confirmationMessage };
}

/**
 * Initializes RevenueCat / Google Play Billing on Capacitor Android.
 * Safe no-op in web browsers.
 */
export async function initializeBilling(): Promise<void> {
  if (billingInitialized) return;
  const plugin = getNativeBillingPlugin();
  if (!plugin) return;

  try {
    await plugin.configure?.({});
    await plugin.getOfferings?.();
    billingInitialized = true;
  } catch {
    // Keep app playable even if store service is temporarily unreachable
  }
}

/**
 * Executes a purchase for a Google Play Console product ID.
 * - On Capacitor Android: invokes RevenueCat (`Purchases`) or Google Play Billing bridge.
 * - On Web browser preview: simulates a 1-second sandbox billing flow for local testing.
 */
export function purchaseProduct(productId: PurchaseProductId): Promise<PurchaseResult> {
  const product = STORE_PRODUCTS[productId];
  if (!product) {
    return Promise.resolve({
      success: false,
      productId,
      mode: 'error',
      message: 'المنتج غير متوفر حالياً',
    });
  }

  if (!product.consumable && isProductOwned(productId)) {
    return Promise.resolve({
      success: true,
      productId,
      mode: 'already_owned',
      message: 'هذا العنصر مملوك بالفعل!',
    });
  }

  if (activePurchasePromise) {
    return Promise.resolve({
      success: false,
      productId,
      mode: 'cancelled',
      message: 'هناك عملية شراء قيد التنفيذ حالياً',
    });
  }

  const run = (async (): Promise<PurchaseResult> => {
    const plugin = getNativeBillingPlugin();
    if (plugin) {
      try {
        if (!billingInitialized) {
          await initializeBilling();
        }
        if (plugin.purchaseStoreProduct) {
          const res = await plugin.purchaseStoreProduct({ productIdentifier: productId });
          persistOwnedProduct(productId);
          return {
            success: true,
            productId,
            mode: 'native',
            transactionId: res?.transaction?.transactionIdentifier,
            message: 'تم الشراء عبر Google Play بنجاح',
          };
        }
        if (plugin.purchaseProduct) {
          const res = await plugin.purchaseProduct({ productId });
          if (res?.purchased === false) {
            return {
              success: false,
              productId,
              mode: 'cancelled',
              message: 'تم إلغاء عملية الشراء',
            };
          }
          persistOwnedProduct(productId);
          return {
            success: true,
            productId,
            mode: 'native',
            transactionId: res?.transactionId,
            message: 'تم الشراء عبر Google Play بنجاح',
          };
        }
      } catch {
        return {
          success: false,
          productId,
          mode: 'error',
          message: 'تعذر إتمام عملية الشراء. حاول مرة أخرى.',
        };
      }
    }

    // Web browser sandbox: crisp 1-second simulated billing flow
    await new Promise<void>((resolve) => {
      const timer = typeof window !== 'undefined' ? window.setTimeout : setTimeout;
      timer(resolve, BILLING_CONFIG.mockPurchaseDurationMs);
    });

    persistOwnedProduct(productId);
    return {
      success: true,
      productId,
      mode: 'mock',
      transactionId: `MOCK-${productId}-${Date.now()}`,
      message: 'تم إتمام الشراء التجريبي بنجاح',
    };
  })();

  activePurchasePromise = run.finally(() => {
    activePurchasePromise = null;
  });
  return activePurchasePromise;
}

/**
 * Restores non-consumable purchases (`remove_ads`, `pro_bundle_car`) from RevenueCat / localStorage.
 */
export async function restorePurchases(): Promise<RestoreResult> {
  const plugin = getNativeBillingPlugin();
  if (plugin?.restorePurchases) {
    try {
      const res = await plugin.restorePurchases();
      const ids = [
        ...(res?.customerInfo?.allPurchasedProductIdentifiers ?? []),
        ...(res?.productIds ?? []),
      ].filter((id): id is PurchaseProductId => isValidProductId(id));
      for (const id of ids) {
        persistOwnedProduct(id);
      }
      return {
        success: true,
        restoredProducts: Array.from(new Set([...getOwnedProducts(), ...ids])),
        mode: 'native',
      };
    } catch {
      return {
        success: false,
        restoredProducts: getOwnedProducts(),
        mode: 'native',
      };
    }
  }

  await new Promise<void>((resolve) => {
    const timer = typeof window !== 'undefined' ? window.setTimeout : setTimeout;
    timer(resolve, 650);
  });

  return {
    success: true,
    restoredProducts: getOwnedProducts(),
    mode: 'mock',
  };
}
