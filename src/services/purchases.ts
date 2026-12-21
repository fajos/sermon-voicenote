import { Platform } from 'react-native';
import Purchases, { PRODUCT_CATEGORY } from 'react-native-purchases';
import { fetchAccountStatus } from './api';
import {
  CREDIT_PACK_PRODUCTS,
  SUBSCRIPTION_PRODUCTS,
} from './purchases.shared';
import type {
  PaywallProduct,
  PlanProductId,
  PurchaseActionResult,
  PurchaseOptions,
} from './purchases.shared';

export { CREDIT_PACK_PRODUCTS, SUBSCRIPTION_PRODUCTS };
export type {
  PaywallProduct,
  PlanProductId,
  PurchaseActionResult,
  PurchaseOptions,
};

let configured = false;
let currentLoggedInUid: string | null = null;

function getRevenueCatApiKey(): string {
  // In development (__DEV__), prefer the RevenueCat Test Store key when set
  if (__DEV__) {
    const testKey = (process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY || '').trim();
    if (testKey) return testKey;
  }
  if (Platform.OS === 'ios') {
    return (process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || '').trim();
  }
  if (Platform.OS === 'android') {
    return (process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || '').trim();
  }
  return '';
}

function ensureRevenueCatConfigured(): boolean {
  if (configured) return true;
  const apiKey = getRevenueCatApiKey();
  if (!apiKey) return false;
  try {
    Purchases.configure({ apiKey });
    configured = true;
    return true;
  } catch {
    // Expected inside Expo Go where native store billing isn't linked
    return false;
  }
}

export async function syncPurchaseUser(uid: string | null): Promise<void> {
  if (!ensureRevenueCatConfigured()) return;
  try {
    if (uid && uid !== currentLoggedInUid) {
      await Purchases.logIn(uid);
      currentLoggedInUid = uid;
    } else if (!uid && currentLoggedInUid) {
      await Purchases.logOut();
      currentLoggedInUid = null;
    }
  } catch {
    // Ignore in Expo Go or offline states
  }
}

export async function purchaseProduct(
  product: PaywallProduct,
  _options?: PurchaseOptions
): Promise<PurchaseActionResult> {
  if (!ensureRevenueCatConfigured()) {
    return {
      ok: false,
      message:
        'In-app purchases require an EAS development or store build with EXPO_PUBLIC_REVENUECAT_IOS_KEY / EXPO_PUBLIC_REVENUECAT_ANDROID_KEY configured.',
    };
  }

  try {
    const category =
      product.kind === 'credit_pack'
        ? PRODUCT_CATEGORY.NON_SUBSCRIPTION
        : PRODUCT_CATEGORY.SUBSCRIPTION;

    const storeProducts = await Purchases.getProducts([product.id], category);
    if (!storeProducts || storeProducts.length === 0) {
      return {
        ok: false,
        message: `Product "${product.id}" is not yet active in the store. Add it in App Store Connect / Google Play Console and RevenueCat.`,
      };
    }

    await Purchases.purchaseStoreProduct(storeProducts[0]);
    const status = await fetchAccountStatus().catch(() => null);
    return {
      ok: true,
      message: `${product.name} purchased! Your minutes will reflect shortly.`,
      quota: status?.quota ?? null,
    };
  } catch (err) {
    const maybeErr = err as { userCancelled?: boolean; message?: string };
    if (maybeErr?.userCancelled) {
      return { ok: false, message: 'Purchase canceled.' };
    }
    return {
      ok: false,
      message: maybeErr?.message || 'Unable to complete purchase right now.',
    };
  }
}

export async function restorePurchases(): Promise<PurchaseActionResult> {
  try {
    if (ensureRevenueCatConfigured()) {
      await Purchases.restorePurchases();
    }
    const status = await fetchAccountStatus().catch(() => null);
    if (status?.quota && status.quota.plan !== 'free') {
      return {
        ok: true,
        message: `Restored ${status.quota.plan.toUpperCase()} plan (${Math.round(
          status.quota.remainingMinutes
        )} minutes remaining).`,
        quota: status.quota,
      };
    }
    return {
      ok: true,
      message: 'Restore completed. No active store subscription was found for this device.',
      quota: status?.quota ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Unable to restore purchases right now.',
    };
  }
}
