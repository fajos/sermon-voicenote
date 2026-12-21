import {
  applyBillingEvent,
  getSystemConfig,
  isFirebaseAdminConfigured,
  resolveProductGrant,
} from '../_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from '../_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

export async function POST(request) {
  const expectedSecret = (process.env.REVENUECAT_WEBHOOK_SECRET || '').trim();
  if (expectedSecret) {
    const authHeader = (
      request.headers.get('authorization') ||
      request.headers.get('Authorization') ||
      ''
    ).trim();
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token !== expectedSecret) {
      return jsonResponse({ error: 'Unauthorized webhook request.' }, 401);
    }
  }

  if (!isFirebaseAdminConfigured()) {
    return jsonResponse({ error: 'Firebase backend is not configured.' }, 503);
  }

  try {
    const body = await request.json();
    const event = body?.event;
    if (!event || !event.type) {
      return jsonResponse({ error: 'Invalid RevenueCat payload.' }, 400);
    }

    const eventType = String(event.type).toUpperCase();
    if (eventType === 'TEST') {
      return jsonResponse({ ok: true, message: 'RevenueCat webhook test received.' });
    }

    const uid = String(event.app_user_id || '').trim();
    const eventId = `rc_${event.id || `${eventType}_${Date.now()}`}`;
    const productId = String(event.product_id || '').trim();
    const email = String(event.subscriber_attributes?.$email?.value || '').trim();
    const expiresAt =
      typeof event.expiration_at_ms === 'number' && event.expiration_at_ms > 0
        ? new Date(event.expiration_at_ms).toISOString()
        : null;

    if (!uid) {
      return jsonResponse({ ok: true, ignored: 'Missing app_user_id' });
    }

    const sysConfig = await getSystemConfig();
    const grant = resolveProductGrant(productId, sysConfig);

    if (
      eventType === 'INITIAL_PURCHASE' ||
      eventType === 'RENEWAL' ||
      eventType === 'UNCANCELLATION' ||
      eventType === 'PRODUCT_CHANGE'
    ) {
      if (!grant) {
        return jsonResponse({ ok: true, ignored: `Unknown product_id: ${productId}` });
      }
      const result = await applyBillingEvent({
        eventId,
        uid,
        email,
        action: grant.kind === 'credit_pack' ? 'credit_pack' : 'subscription_active',
        plan: grant.plan || 'pro',
        minutes: grant.minutes,
        provider: 'revenuecat',
        productId: grant.productId,
        expiresAt,
      });
      return jsonResponse({ ok: true, ...result });
    }

    if (eventType === 'CANCELLATION') {
      const result = await applyBillingEvent({
        eventId,
        uid,
        email,
        action: 'subscription_canceled',
        plan: grant?.plan || 'pro',
        minutes: 0,
        provider: 'revenuecat',
        productId: grant?.productId || productId,
        expiresAt,
      });
      return jsonResponse({ ok: true, ...result });
    }

    if (eventType === 'NON_RENEWING_PURCHASE') {
      if (!grant) {
        return jsonResponse({ ok: true, ignored: `Unknown product_id: ${productId}` });
      }
      const result = await applyBillingEvent({
        eventId,
        uid,
        email,
        action: 'credit_pack',
        plan: null,
        minutes: grant.minutes,
        provider: 'revenuecat',
        productId: grant.productId,
      });
      return jsonResponse({ ok: true, ...result });
    }

    if (eventType === 'EXPIRATION') {
      const result = await applyBillingEvent({
        eventId,
        uid,
        email,
        action: 'subscription_expired',
        plan: 'free',
        minutes: 0,
        provider: 'revenuecat',
        productId,
      });
      return jsonResponse({ ok: true, ...result });
    }

    return jsonResponse({ ok: true, ignored: eventType });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Webhook processing failed.' },
      500
    );
  }
}
