import crypto from 'node:crypto';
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

function verifyWebhookSignature(rawBody, request, signingSecret) {
  // 1. Traditional x-paystack-signature (HMAC-SHA512 hex of rawBody)
  const legacySig = (request.headers.get('x-paystack-signature') || '').trim();
  if (legacySig) {
    const expected = crypto
      .createHmac('sha512', signingSecret)
      .update(rawBody)
      .digest('hex');
    if (legacySig === expected) return true;
  }

  // 2. Modern Paystack-Signature header (t=<timestamp>,v1=<hex>)
  const modernSig = (request.headers.get('paystack-signature') || '').trim();
  if (modernSig) {
    const parts = Object.fromEntries(
      modernSig.split(',').map((kv) => kv.trim().split('='))
    );
    if (parts.t && parts.v1) {
      const expectedSha512 = crypto
        .createHmac('sha512', signingSecret)
        .update(`${parts.t}.${rawBody}`)
        .digest('hex');
      const expectedSha256 = crypto
        .createHmac('sha256', signingSecret)
        .update(`${parts.t}.${rawBody}`)
        .digest('hex');
      if (parts.v1 === expectedSha512 || parts.v1 === expectedSha256) {
        return true;
      }
    }
  }

  return false;
}

async function verifyTransactionWithPaystackApi(reference, apiKey) {
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    }
  );
  if (!res.ok) return null;
  const json = await res.json();
  if (!json?.status || json?.data?.status !== 'success') return null;
  return json.data;
}

export async function POST(request) {
  // Outbound API key (Restricted Key rk_live_... / rk_test_...)
  const paystackApiKey = (
    process.env.PAYSTACK_API_KEY ||
    process.env.PAYSTACK_RESTRICTED_KEY ||
    process.env.PAYSTACK_SECRET_KEY ||
    ''
  ).trim();

  // Dedicated Webhook Signing Secret (recommended) or legacy sk_live_ secret key
  const webhookSigningSecret = (
    process.env.PAYSTACK_WEBHOOK_SECRET ||
    process.env.PAYSTACK_SECRET_KEY ||
    ''
  ).trim();

  if (!paystackApiKey && !webhookSigningSecret) {
    return jsonResponse(
      { error: 'Paystack keys are not configured on the server.' },
      503
    );
  }

  try {
    const rawBody = await request.text();
    const payload = JSON.parse(rawBody);
    const eventType = String(payload?.event || '');

    if (eventType !== 'charge.success') {
      return jsonResponse({ ok: true, ignored: eventType });
    }

    let data = payload?.data || {};
    const reference = String(data.reference || '').trim();

    // Primary check: verify webhook HMAC signature if signing secret is configured
    let verified = false;
    if (webhookSigningSecret && !webhookSigningSecret.startsWith('rk_')) {
      verified = verifyWebhookSignature(rawBody, request, webhookSigningSecret);
    }

    // Fallback/second-factor check: if using a Restricted Key (rk_live_...) without
    // a separate webhook signing secret, verify the transaction directly with Paystack API.
    if (!verified && paystackApiKey && reference) {
      const apiTx = await verifyTransactionWithPaystackApi(reference, paystackApiKey);
      if (apiTx) {
        verified = true;
        data = apiTx;
      }
    }

    if (!verified) {
      return jsonResponse({ error: 'Unable to verify Paystack webhook event.' }, 401);
    }

    if (!isFirebaseAdminConfigured()) {
      return jsonResponse({ error: 'Firebase backend is not configured.' }, 503);
    }

    const metadata = data.metadata || {};
    const productId = String(metadata.productId || '').trim();
    const email = String(metadata.email || data.customer?.email || '').trim();
    const uid = String(
      metadata.uid || (email ? `guest_${email.toLowerCase()}` : '')
    ).trim();

    const sysConfig = await getSystemConfig();
    const grant = resolveProductGrant(productId, sysConfig);
    if (!grant || !uid) {
      return jsonResponse({ ok: true, ignored: 'Missing grant or uid' });
    }

    const days =
      grant.productId === 'pro_yearly'
        ? 365
        : grant.kind === 'subscription'
        ? 30
        : 0;
    const expiresAt =
      days > 0
        ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
        : null;

    const result = await applyBillingEvent({
      eventId: `paystack_${reference || Date.now()}`,
      uid,
      email,
      action: grant.kind === 'credit_pack' ? 'credit_pack' : 'subscription_active',
      plan: grant.plan || 'pro',
      minutes: grant.minutes,
      provider: 'paystack',
      productId: grant.productId,
      expiresAt,
    });

    return jsonResponse({ ok: true, ...result });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Paystack webhook error.' },
      500
    );
  }
}
