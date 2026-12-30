import { NativePurchases, PURCHASE_TYPE, Transaction } from '@capgo/native-purchases';

export const ADS_REMOVED_STORAGE_KEY = 'desi_gangster_ads_removed_v1';

export const STORE_PRODUCT_IDS = {
  VIP_PASS: 'vip_pass',
  CASH_50K: 'cash_pack_50k',
  REMOVE_ADS: 'remove_ads',
} as const;

export type StoreProductId = (typeof STORE_PRODUCT_IDS)[keyof typeof STORE_PRODUCT_IDS];

export interface StoreItemMeta {
  id: StoreProductId;
  title: string;
  subtitle: string;
  badge: string;
  defaultPrice: string;
  isConsumable: boolean;
}

export const STORE_ITEMS: StoreItemMeta[] = [
  {
    id: STORE_PRODUCT_IDS.VIP_PASS,
    title: 'VIP Pass',
    subtitle: 'Unlocks Lifetime VIP, all VIP cheat codes (888 Tank, 555 Laser) & special vehicles.',
    badge: 'LIFETIME',
    defaultPrice: '₹49',
    isConsumable: false,
  },
  {
    id: STORE_PRODUCT_IDS.CASH_50K,
    title: '₹50,000 Game Cash',
    subtitle: 'Adds ₹50,000 instantly to your in-game cash balance for guns, armor & cars.',
    badge: 'INSTANT CASH',
    defaultPrice: '₹99',
    isConsumable: true,
  },
  {
    id: STORE_PRODUCT_IDS.REMOVE_ADS,
    title: 'Remove Ads',
    subtitle: 'Removes forced banner & pop-up ads permanently. Optional rewarded ads stay available.',
    badge: 'NO FORCED ADS',
    defaultPrice: '₹79',
    isConsumable: false,
  },
];

const PRODUCT_ID_SET = new Set<string>(Object.values(STORE_PRODUCT_IDS));

export function isKnownStoreProductId(id: string): id is StoreProductId {
  return PRODUCT_ID_SET.has(id);
}

export function loadAdsRemoved(): boolean {
  try {
    return window.localStorage.getItem(ADS_REMOVED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAdsRemoved(removed: boolean): void {
  try {
    window.localStorage.setItem(ADS_REMOVED_STORAGE_KEY, removed ? 'true' : 'false');
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}

export function isTransactionOwned(tx: Transaction): boolean {
  // Android: Google Play reports "1" (or "PURCHASED") when completed; "0" is pending.
  if (typeof tx.purchaseState === 'string') {
    return tx.purchaseState === '1' || tx.purchaseState === 'PURCHASED';
  }
  // iOS / StoreKit 2: non-revoked and active (or one-time non-subscription purchase)
  if (tx.revocationDate) return false;
  if (typeof tx.isActive === 'boolean') return tx.isActive;
  return Boolean(tx.transactionId);
}

function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

export async function checkBillingAvailable(): Promise<boolean> {
  if (!isNativeCapacitor()) return false;
  try {
    const res = await NativePurchases.isBillingSupported();
    return Boolean(res?.isBillingSupported);
  } catch {
    return false;
  }
}

export async function fetchStorePrices(): Promise<Partial<Record<StoreProductId, string>>> {
  const prices: Partial<Record<StoreProductId, string>> = {};
  if (!isNativeCapacitor()) return prices;
  try {
    const supported = await checkBillingAvailable();
    if (!supported) return prices;
    const { products } = await NativePurchases.getProducts({
      productIdentifiers: STORE_ITEMS.map((item) => item.id),
      productType: PURCHASE_TYPE.INAPP,
    });
    for (const p of products) {
      if (isKnownStoreProductId(p.identifier) && p.priceString) {
        prices[p.identifier] = p.priceString;
      }
    }
  } catch {
    // Fall back silently to default prices when store prices cannot be queried
  }
  return prices;
}

export interface RestoreResult {
  supported: boolean;
  hasVip: boolean;
  hasRemoveAds: boolean;
  error?: string;
}

export async function restoreOwnedEntitlements(
  runRestoreSync = true,
  onStatus?: (message: string) => void
): Promise<RestoreResult> {
  if (!isNativeCapacitor()) {
    return { supported: false, hasVip: false, hasRemoveAds: false };
  }
  try {
    onStatus?.('Google Play से जुड़ रहे हैं…');
    const supported = await checkBillingAvailable();
    if (!supported) {
      return { supported: false, hasVip: false, hasRemoveAds: false };
    }

    if (runRestoreSync) {
      onStatus?.('पुरानी ख़रीदारी जाँच रहे हैं…');
      try {
        await NativePurchases.restorePurchases();
      } catch {
        // Continue to getPurchases even if sync call is unavailable/cached
      }
    }

    const { purchases } = await NativePurchases.getPurchases({
      productType: PURCHASE_TYPE.INAPP,
    });

    let hasVip = false;
    let hasRemoveAds = false;

    for (const tx of purchases) {
      if (!isTransactionOwned(tx)) continue;
      if (tx.productIdentifier === STORE_PRODUCT_IDS.VIP_PASS) hasVip = true;
      if (tx.productIdentifier === STORE_PRODUCT_IDS.REMOVE_ADS) hasRemoveAds = true;
    }

    return { supported: true, hasVip, hasRemoveAds };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to check previous purchases.';
    return { supported: true, hasVip: false, hasRemoveAds: false, error: message };
  }
}

export interface PurchaseResult {
  ok: boolean;
  cancelled?: boolean;
  pending?: boolean;
  error?: string;
  transaction?: Transaction;
}

export async function purchaseStoreItem(
  productId: StoreProductId,
  onStatus?: (message: string) => void
): Promise<PurchaseResult> {
  const item = STORE_ITEMS.find((i) => i.id === productId);
  if (!item) {
    return { ok: false, error: 'Unknown store product.' };
  }
  if (!isNativeCapacitor()) {
    return {
      ok: false,
      error: 'Google Play Billing is available only in the installed Android app.',
    };
  }

  try {
    onStatus?.('Google Play से जुड़ रहे हैं…');
    const supported = await checkBillingAvailable();
    if (!supported) {
      return {
        ok: false,
        error: 'Google Play Billing is available only in the installed Android app.',
      };
    }

    onStatus?.('खरीदारी विंडो खुल रही है…');
    const transaction = await NativePurchases.purchaseProduct({
      productIdentifier: productId,
      productType: PURCHASE_TYPE.INAPP,
      isConsumable: item.isConsumable,
    });

    if (transaction.purchaseState === '0' || transaction.purchaseState === 'PENDING') {
      return {
        ok: false,
        pending: true,
        error: 'Payment is pending. Your reward will unlock automatically once confirmed.',
      };
    }

    onStatus?.('पुष्टि हो रही है…');
    if (!isTransactionOwned(transaction)) {
      return {
        ok: false,
        error: 'Purchase could not be confirmed yet.',
      };
    }

    return { ok: true, transaction };
  } catch (err) {
    const errObj = err as { code?: string; message?: string };
    const code = errObj?.code ?? '';
    const rawMsg = errObj?.message ?? 'Purchase failed. Please try again.';

    if (code === 'USER_CANCELED' || /cancel/i.test(rawMsg)) {
      return { ok: false, cancelled: true, error: 'Purchase cancelled.' };
    }
    if (code === 'PURCHASE_PENDING') {
      return {
        ok: false,
        pending: true,
        error: 'Payment is pending. Your reward will unlock automatically once confirmed.',
      };
    }
    if (code === 'ITEM_ALREADY_OWNED') {
      return {
        ok: true,
        error: 'Already owned! Restored to your account.',
      };
    }

    return { ok: false, error: rawMsg };
  }
}

export async function subscribeToPurchaseUpdates(
  onPurchased: (productId: StoreProductId) => void
): Promise<(() => void) | null> {
  if (!isNativeCapacitor()) return null;
  try {
    const supported = await checkBillingAvailable();
    if (!supported) return null;

    const handle = await NativePurchases.addListener('transactionUpdated', (tx: Transaction) => {
      if (!isTransactionOwned(tx)) return;
      if (isKnownStoreProductId(tx.productIdentifier)) {
        onPurchased(tx.productIdentifier);
      }
    });

    return () => {
      handle.remove().catch(() => {
        // Ignore listener removal errors on teardown
      });
    };
  } catch {
    return null;
  }
}
