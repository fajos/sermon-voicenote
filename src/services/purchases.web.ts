import { fetchAccountStatus } from './api';
import { getCurrentIdToken } from './firebase';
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

function getWebApiBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1')
  ) {
    return 'https://sermon-voicenote.vercel.app';
  }
  return '';
}

export async function syncPurchaseUser(_uid: string | null): Promise<void> {
  // Web uses Paystack checkout directly; Firebase UID is sent via Bearer token.
}

export interface LocalStoreSubscription {
  activeProductId: string | null;
  expiresAt: string | null;
  canceled: boolean;
}

export async function fetchLocalStoreSubscription(): Promise<LocalStoreSubscription | null> {
  return null;
}

export async function fetchStorePriceMap(): Promise<Record<string, string>> {
  return {};
}

export async function purchaseProduct(
  product: PaywallProduct,
  options?: PurchaseOptions
): Promise<PurchaseActionResult> {
  const email = (options?.email || '').trim();
  const token = await getCurrentIdToken();
  const baseUrl = getWebApiBaseUrl();

  if (!token && !email) {
    return {
      ok: false,
      message: 'Enter your email address below to continue to Paystack checkout.',
    };
  }

  try {
    const callbackUrl =
      typeof window !== 'undefined' ? window.location.origin : undefined;

    const response = await fetch(`${baseUrl}/api/paystack/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        productId: product.id,
        email,
        callbackUrl,
      }),
    });

    const data = (await response.json()) as {
      authorizationUrl?: string;
      error?: string;
    };

    if (!response.ok || !data.authorizationUrl) {
      return {
        ok: false,
        message: data.error || 'Unable to start Paystack checkout.',
      };
    }

    if (typeof window !== 'undefined') {
      window.location.href = data.authorizationUrl;
    }

    return {
      ok: true,
      message: 'Redirecting to Paystack secure checkout...',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Could not reach Paystack checkout service.',
    };
  }
}

export async function restorePurchases(): Promise<PurchaseActionResult> {
  try {
    const status = await fetchAccountStatus();
    if (status.quota && status.quota.plan !== 'free') {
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
      message:
        'Checked your account balance. If you paid on web with a different email, sign in with that email to see your credits.',
      quota: status.quota,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Unable to check purchase status right now.',
    };
  }
}
