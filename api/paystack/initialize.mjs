import {
  authenticateRequest,
  getSystemConfig,
  isFirebaseAdminConfigured,
  resolveProductGrant,
} from '../_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from '../_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

export async function POST(request) {
  // Supports modern Paystack Restricted Keys (rk_live_... / rk_test_...) or legacy Secret Keys
  const paystackApiKey = (
    process.env.PAYSTACK_API_KEY ||
    process.env.PAYSTACK_RESTRICTED_KEY ||
    process.env.PAYSTACK_SECRET_KEY ||
    ''
  ).trim();
  if (!paystackApiKey) {
    return jsonResponse(
      {
        error:
          'Web checkout is not configured yet. Add PAYSTACK_API_KEY (your rk_live_... / rk_test_... key) in Vercel Environment Variables.',
      },
      503
    );
  }

  try {
    const body = await request.json();
    const productId = String(body?.productId || '').trim();
    const callbackUrl = String(body?.callbackUrl || '').trim();
    let email = String(body?.email || '').trim();
    let uid = '';

    // If user is signed in, attach their Firebase UID automatically;
    // otherwise allow guest web checkout using their receipt email.
    if (isFirebaseAdminConfigured()) {
      const authHeader =
        request.headers.get('authorization') ||
        request.headers.get('Authorization') ||
        '';
      if (authHeader) {
        const user = await authenticateRequest(request);
        uid = user.uid;
        if (!email) email = user.email;
      }
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(
        { error: 'Please enter a valid email address for your Paystack receipt.' },
        400
      );
    }

    const sysConfig = await getSystemConfig();
    const grant = resolveProductGrant(productId, sysConfig);
    if (!grant) {
      return jsonResponse({ error: 'Selected plan or credit pack is invalid.' }, 400);
    }

    // Paystack expects amount in lowest currency subunit (cents for USD, kobo for NGN).
    // Configure PAYSTACK_CURRENCY=USD (default) or NGN with PAYSTACK_NGN_RATE in Vercel env vars.
    const currency = (process.env.PAYSTACK_CURRENCY || 'USD').trim().toUpperCase();
    const ngnRate = Number(process.env.PAYSTACK_NGN_RATE || 1600);
    const amountSubunit =
      currency === 'NGN'
        ? Math.round((grant.usdCents / 100) * ngnRate * 100)
        : grant.usdCents;

    const reference = `sv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      email,
      amount: amountSubunit,
      currency,
      reference,
      metadata: {
        uid: uid || `guest_${email.toLowerCase()}`,
        email,
        productId: grant.productId,
        kind: grant.kind,
        minutes: grant.minutes,
      },
    };
    if (callbackUrl) {
      payload.callback_url = callbackUrl;
    }

    const upstream = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paystackApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await upstream.json();
    if (!upstream.ok || !data?.status || !data?.data?.authorization_url) {
      return jsonResponse(
        {
          error:
            data?.message ||
            'Unable to start Paystack checkout. Please try again.',
        },
        502
      );
    }

    return jsonResponse({
      ok: true,
      authorizationUrl: data.data.authorization_url,
      reference: data.data.reference,
    });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return jsonResponse(
      {
        error:
          err instanceof Error ? err.message : 'Unable to initialize checkout.',
      },
      status
    );
  }
}
