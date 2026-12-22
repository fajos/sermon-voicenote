import crypto from 'node:crypto';

export const DEFAULT_SYSTEM_CONFIG = {
  freeWelcomeMinutes: Number(process.env.FREE_WELCOME_MINUTES || 15),
  transcriptionModel: process.env.OPENAI_TRANSCRIPTION_MODEL || 'gpt-transcribe',
  structuringModel: process.env.OPENAI_STRUCTURING_MODEL || 'gpt-6.1-terra',
  maintenanceMode: false,
  maintenanceMessage: '',
  paywallEnabled: true,
  proMonthlyPriceLabel: '$6.99',
  proMonthlyMinutes: 900,
  proYearlyPriceLabel: '$59.99',
  proYearlyMinutes: 900,
  churchMonthlyPriceLabel: '$39.00',
  churchMonthlyMinutes: 2400,
  pack5hPriceLabel: '$4.99',
  pack15hPriceLabel: '$11.99',
  pack40hPriceLabel: '$24.99',
  paystackCurrency: process.env.PAYSTACK_CURRENCY || 'NGN',
  proMonthlyNgn: 4500,
  proYearlyNgn: 45000,
  churchMonthlyNgn: 25000,
  pack5hNgn: 3000,
  pack15hNgn: 7500,
  pack40hNgn: 16000,
  supportEmail: 'support@fajostech.com',
  minAppVersion: '1.0.0',
  iosStoreUrl: 'https://apps.apple.com/',
  androidStoreUrl: 'https://play.google.com/store/apps/details?id=com.fajostech.sermonvoicenote',
};

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

let cachedCerts = null;
let cachedCertsExpiresAt = 0;
let cachedAccessToken = null;
let cachedAccessTokenExpiresAt = 0;
let cachedSystemConfig = null;
let cachedSystemConfigExpiresAt = 0;

function resolveServiceAccount() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    const parsed = JSON.parse(rawJson);
    if (parsed.private_key) {
      parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
    }
    return parsed;
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '')
    .trim()
    .replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey,
    };
  }

  return null;
}

export function isFirebaseAdminConfigured() {
  try {
    const sa = resolveServiceAccount();
    return Boolean(sa?.project_id && sa?.client_email && sa?.private_key);
  } catch {
    return false;
  }
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(normalized, 'base64');
}

async function getGooglePublicCerts() {
  const now = Date.now();
  if (cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to load Firebase signing certificates.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = await res.json();
  cachedCertsExpiresAt = now + Math.max(60, maxAgeSec - 60) * 1000;
  return cachedCerts;
}

export async function authenticateRequest(request) {
  const authHeader =
    request.headers.get('authorization') ||
    request.headers.get('Authorization') ||
    '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    const err = new Error('Please sign in to transcribe and organize sermons.');
    err.status = 401;
    throw err;
  }

  const token = match[1].trim();
  const sa = resolveServiceAccount();
  const projectId = sa?.project_id || process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '';

  try {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Invalid token format.');

    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
    const signature = base64UrlDecode(parts[2]);

    if (header.alg !== 'RS256' || !header.kid) {
      throw new Error('Invalid token header.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) {
      throw new Error('Token expired.');
    }
    if (projectId && payload.aud !== projectId) {
      throw new Error('Token audience mismatch.');
    }
    if (projectId && payload.iss !== `https://securetoken.google.com/${projectId}`) {
      throw new Error('Token issuer mismatch.');
    }
    if (!payload.sub || typeof payload.sub !== 'string') {
      throw new Error('Missing user subject.');
    }

    const certs = await getGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) {
      throw new Error('Unknown signing key.');
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();

    if (!verifier.verify(certPem, signature)) {
      throw new Error('Invalid token signature.');
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      name: typeof payload.name === 'string' ? payload.name : '',
    };
  } catch {
    const err = new Error('Your session expired. Please sign in again.');
    err.status = 401;
    throw err;
  }
}

/**
 * Supports both signed-in Firebase users (Bearer token) AND unsigned-in
 * iOS/Android buyers (X-RC-App-User-Id: $RCAnonymousID:...) whose purchase
 * was verified and recorded in Firestore by our RevenueCat webhook.
 * Satisfies Apple Guideline 5.1.1(v) (no sign-in required after IAP).
 */
export async function authenticateRequestOrAnonymousBuyer(request) {
  const authHeader =
    request.headers.get('authorization') ||
    request.headers.get('Authorization') ||
    '';
  if (authHeader.trim()) {
    return authenticateRequest(request);
  }

  const rcAnonId = (
    request.headers.get('x-rc-app-user-id') ||
    request.headers.get('X-RC-App-User-Id') ||
    ''
  ).trim();

  if (rcAnonId && rcAnonId.startsWith('$RCAnonymousID:') && rcAnonId.length <= 128) {
    const existing = await firestoreGet(`users/${rcAnonId}`);
    if (existing) {
      return {
        uid: rcAnonId,
        email: existing.email || '',
        name: '',
        isAnonymousBuyer: true,
      };
    }
  }

  const err = new Error('Please sign in or purchase a plan to transcribe and organize sermons.');
  err.status = 401;
  throw err;
}

async function getServiceAccountAccessToken() {
  const now = Date.now();
  if (cachedAccessToken && now < cachedAccessTokenExpiresAt) {
    return cachedAccessToken;
  }

  const sa = resolveServiceAccount();
  if (!sa) {
    throw new Error('Firebase service account is not configured.');
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit',
      aud: GOOGLE_TOKEN_URL,
      iat,
      exp,
    })
  );

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claimSet}`);
  signer.end();
  const sig = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${header}.${claimSet}.${sig}`;

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google OAuth token exchange failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  cachedAccessToken = data.access_token;
  cachedAccessTokenExpiresAt =
    now + Math.max(60, Number(data.expires_in || 3600) - 120) * 1000;
  return cachedAccessToken;
}

// --- Minimal Firestore REST helpers ---
function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('mapValue' in val) {
    const out = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function fromFirestoreDoc(doc) {
  const out = {};
  const fields = doc?.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return fields;
}

function firestoreDocUrl(path) {
  const sa = resolveServiceAccount();
  return `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/${path}`;
}

async function firestoreGet(path) {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(firestoreDocUrl(path), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore read failed (${res.status}): ${errText}`);
  }
  return fromFirestoreDoc(await res.json());
}

async function firestoreSet(path, data) {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(firestoreDocUrl(path), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore write failed (${res.status}): ${errText}`);
  }
  return fromFirestoreDoc(await res.json());
}

async function firestoreAdd(collectionPath, data) {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(firestoreDocUrl(collectionPath), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!res.ok) return null;
  return res.json();
}

async function firestoreListDocNames(collectionPath) {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(`${firestoreDocUrl(collectionPath)}?pageSize=200`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.documents)
    ? data.documents.map((d) => d.name).filter(Boolean)
    : [];
}

async function firestoreDeleteFullName(fullDocName) {
  const token = await getServiceAccountAccessToken();
  await fetch(`https://firestore.googleapis.com/v1/${fullDocName}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

async function firestoreDelete(path) {
  const token = await getServiceAccountAccessToken();
  await fetch(firestoreDocUrl(path), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Remote System Config (Firestore: system_config/app) ---
export async function getSystemConfig() {
  const now = Date.now();
  if (cachedSystemConfig && now < cachedSystemConfigExpiresAt) {
    return cachedSystemConfig;
  }

  if (!isFirebaseAdminConfigured()) {
    return { ...DEFAULT_SYSTEM_CONFIG };
  }

  try {
    let doc = await firestoreGet('system_config/app');
    const missingKeys = !doc
      ? Object.keys(DEFAULT_SYSTEM_CONFIG)
      : Object.keys(DEFAULT_SYSTEM_CONFIG).filter(
          (k) => doc[k] === undefined
        );

    if (!doc || missingKeys.length > 0) {
      // Auto-seed or backfill any newly added config keys without overwriting existing edits
      const updated = {
        ...DEFAULT_SYSTEM_CONFIG,
        ...(doc || {}),
        updatedAt: new Date().toISOString(),
      };
      await firestoreSet('system_config/app', updated);
      doc = updated;
    }

    const merged = {
      ...DEFAULT_SYSTEM_CONFIG,
      ...doc,
    };
    cachedSystemConfig = merged;
    cachedSystemConfigExpiresAt = now + 60 * 1000; // 60s cache
    return merged;
  } catch {
    return { ...DEFAULT_SYSTEM_CONFIG };
  }
}

export function pickPublicSystemConfig(config) {
  // Never expose internal AI model names to end users
  return {
    freeWelcomeMinutes: Number(config.freeWelcomeMinutes ?? 15),
    maintenanceMode: Boolean(config.maintenanceMode),
    maintenanceMessage: String(config.maintenanceMessage || ''),
    paywallEnabled: config.paywallEnabled !== false,
    proMonthlyPriceLabel: String(config.proMonthlyPriceLabel || '$6.99'),
    proMonthlyMinutes: Number(config.proMonthlyMinutes ?? 900),
    proYearlyPriceLabel: String(config.proYearlyPriceLabel || '$59.99'),
    proYearlyMinutes: Number(config.proYearlyMinutes ?? 900),
    churchMonthlyPriceLabel: String(config.churchMonthlyPriceLabel || '$39.00'),
    churchMonthlyMinutes: Number(config.churchMonthlyMinutes ?? 2400),
    pack5hPriceLabel: String(config.pack5hPriceLabel || '$4.99'),
    pack15hPriceLabel: String(config.pack15hPriceLabel || '$11.99'),
    pack40hPriceLabel: String(config.pack40hPriceLabel || '$24.99'),
    paystackCurrency: String(config.paystackCurrency || 'NGN'),
    proMonthlyNgn: Number(config.proMonthlyNgn ?? 4500),
    proYearlyNgn: Number(config.proYearlyNgn ?? 45000),
    churchMonthlyNgn: Number(config.churchMonthlyNgn ?? 25000),
    pack5hNgn: Number(config.pack5hNgn ?? 3000),
    pack15hNgn: Number(config.pack15hNgn ?? 7500),
    pack40hNgn: Number(config.pack40hNgn ?? 16000),
    supportEmail: String(config.supportEmail || 'support@fajostech.com'),
    minAppVersion: String(config.minAppVersion || '1.0.0'),
    iosStoreUrl: String(config.iosStoreUrl || 'https://apps.apple.com/'),
    androidStoreUrl: String(
      config.androidStoreUrl ||
        'https://play.google.com/store/apps/details?id=com.fajostech.sermonvoicenote'
    ),
  };
}

// --- User Quota & Profile ---
function formatQuotaDoc(uid, email, data) {
  const monthlyMinutes = Math.max(0, Number(data?.monthlyMinutes ?? 0));
  const topupMinutes = Math.max(0, Number(data?.topupMinutes ?? 0));
  const totalMinutesUsed = Math.max(0, Number(data?.totalMinutesUsed ?? 0));
  const plan = data?.plan || 'free';
  return {
    uid,
    email: data?.email || email || '',
    plan,
    monthlyMinutes: Number(monthlyMinutes.toFixed(1)),
    topupMinutes: Number(topupMinutes.toFixed(1)),
    remainingMinutes: Number((monthlyMinutes + topupMinutes).toFixed(1)),
    totalMinutesUsed: Number(totalMinutesUsed.toFixed(1)),
    subscriptionProductId: data?.subscriptionProductId || null,
    subscriptionExpiresAt: data?.subscriptionExpiresAt || null,
    subscriptionCanceled: Boolean(data?.subscriptionCanceled),
    profile: {
      displayName: String(data?.profile?.displayName || ''),
      defaultChurch: String(data?.profile?.defaultChurch || ''),
      defaultLanguageProfile: String(data?.profile?.defaultLanguageProfile || 'auto'),
      includeTranslations:
        typeof data?.profile?.includeTranslations === 'boolean'
          ? data.profile.includeTranslations
          : true,
    },
  };
}

async function fetchRealRevenueCatSubscription(uid) {
  const rcKey = (
    process.env.REVENUECAT_SECRET_API_KEY ||
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ||
    process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ||
    ''
  ).trim();
  if (!rcKey || !uid) return null;

  try {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`,
      {
        headers: {
          Authorization: `Bearer ${rcKey}`,
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const subs = json?.subscriber?.subscriptions || {};
    const now = Date.now();
    let best = null;

    for (const [productId, info] of Object.entries(subs)) {
      if (!info || !info.expires_date) continue;
      const expMs = new Date(info.expires_date).getTime();
      if (Number.isNaN(expMs)) continue;
      if (!best || expMs > best.expMs) {
        const lower = String(productId).toLowerCase();
        const normalizedId = lower.includes('yearly')
          ? 'pro_yearly'
          : lower.includes('church')
          ? 'church_monthly'
          : 'pro_monthly';
        best = {
          productId: normalizedId,
          expiresAt: new Date(expMs).toISOString(),
          canceled: Boolean(info.unsubscribe_detected_at),
          active: expMs > now,
          expMs,
        };
      }
    }
    return best;
  } catch {
    return null;
  }
}

export async function getOrCreateUserQuota(uid, email = '') {
  const existing = await firestoreGet(`users/${uid}`);
  if (existing) {
    if (existing.plan && existing.plan !== 'free' && !existing.subscriptionExpiresAt) {
      const realSub = await fetchRealRevenueCatSubscription(uid);
      if (realSub?.expiresAt) {
        const patched = {
          ...existing,
          subscriptionProductId: realSub.productId || existing.subscriptionProductId || null,
          subscriptionExpiresAt: realSub.expiresAt,
          subscriptionCanceled: Boolean(realSub.canceled),
          updatedAt: new Date().toISOString(),
        };
        await firestoreSet(`users/${uid}`, patched);
        return formatQuotaDoc(uid, email, patched);
      }
    }
    return formatQuotaDoc(uid, email, existing);
  }

  const sysConfig = await getSystemConfig();
  const welcomeMins = Math.max(0, Number(sysConfig.freeWelcomeMinutes ?? 15));
  const nowIso = new Date().toISOString();
  const initial = {
    email,
    plan: 'free',
    monthlyMinutes: 0,
    topupMinutes: welcomeMins,
    totalMinutesUsed: 0,
    profile: {
      displayName: '',
      defaultChurch: '',
      defaultLanguageProfile: 'auto',
      includeTranslations: true,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await firestoreSet(`users/${uid}`, initial);
  return formatQuotaDoc(uid, email, initial);
}

export async function deductUserMinutes(uid, email, minutesToDeduct, meta = {}) {
  const amount = Math.max(0.5, Math.ceil(minutesToDeduct * 2) / 2);
  const existing = await firestoreGet(`users/${uid}`);
  const nowIso = new Date().toISOString();

  let data = existing;
  if (!data) {
    const sysConfig = await getSystemConfig();
    data = {
      email,
      plan: 'free',
      monthlyMinutes: 0,
      topupMinutes: Math.max(0, Number(sysConfig.freeWelcomeMinutes ?? 15)),
      totalMinutesUsed: 0,
      profile: {
        displayName: '',
        defaultChurch: '',
        defaultLanguageProfile: 'auto',
        includeTranslations: true,
      },
      createdAt: nowIso,
    };
  }

  let monthly = Math.max(0, Number(data.monthlyMinutes ?? 0));
  let topup = Math.max(0, Number(data.topupMinutes ?? 0));
  const usedSoFar = Math.max(0, Number(data.totalMinutesUsed ?? 0));

  let remainingToCharge = amount;
  if (monthly >= remainingToCharge) {
    monthly -= remainingToCharge;
    remainingToCharge = 0;
  } else {
    remainingToCharge -= monthly;
    monthly = 0;
    topup = Math.max(0, topup - remainingToCharge);
  }

  const nextPayload = {
    ...data,
    email: data.email || email,
    plan: data.plan || 'free',
    monthlyMinutes: Number(monthly.toFixed(1)),
    topupMinutes: Number(topup.toFixed(1)),
    totalMinutesUsed: Number((usedSoFar + amount).toFixed(1)),
    updatedAt: nowIso,
  };

  await firestoreSet(`users/${uid}`, nextPayload);
  await firestoreAdd(`users/${uid}/usage`, {
    minutesCharged: amount,
    bytes: Number(meta.bytes || 0),
    language: String(meta.language || ''),
    createdAt: nowIso,
  });

  return formatQuotaDoc(uid, email, nextPayload);
}

export async function syncSubscriptionMetadata(uid, email, sub = {}) {
  const existing = await firestoreGet(`users/${uid}`);
  if (!existing || !existing.plan || existing.plan === 'free') {
    return existing ? formatQuotaDoc(uid, email, existing) : null;
  }

  const nextExpiresAt =
    typeof sub.expiresAt === 'string' && !Number.isNaN(new Date(sub.expiresAt).getTime())
      ? new Date(sub.expiresAt).toISOString()
      : existing.subscriptionExpiresAt || null;

  const allowedProducts = new Set(['pro_monthly', 'pro_yearly', 'church_monthly']);
  const nextProductId =
    typeof sub.productId === 'string' && allowedProducts.has(sub.productId)
      ? sub.productId
      : existing.subscriptionProductId || null;

  const nextCanceled =
    typeof sub.canceled === 'boolean'
      ? sub.canceled
      : Boolean(existing.subscriptionCanceled);

  const nextPayload = {
    ...existing,
    subscriptionProductId: nextProductId,
    subscriptionExpiresAt: nextExpiresAt,
    subscriptionCanceled: nextCanceled,
    updatedAt: new Date().toISOString(),
  };

  await firestoreSet(`users/${uid}`, nextPayload);
  return formatQuotaDoc(uid, email, nextPayload);
}

export async function updateUserProfile(uid, email, profilePatch = {}) {
  const existing = await firestoreGet(`users/${uid}`);
  const currentProfile = existing?.profile || {};
  const nowIso = new Date().toISOString();

  const sysConfig = existing ? null : await getSystemConfig();
  const welcomeMins = sysConfig
    ? Math.max(0, Number(sysConfig.freeWelcomeMinutes ?? 15))
    : 0;

  const mergedProfile = {
    displayName:
      typeof profilePatch.displayName === 'string'
        ? profilePatch.displayName.trim().slice(0, 80)
        : String(currentProfile.displayName || ''),
    defaultChurch:
      typeof profilePatch.defaultChurch === 'string'
        ? profilePatch.defaultChurch.trim().slice(0, 120)
        : String(currentProfile.defaultChurch || ''),
    defaultLanguageProfile:
      typeof profilePatch.defaultLanguageProfile === 'string' &&
      profilePatch.defaultLanguageProfile.trim()
        ? profilePatch.defaultLanguageProfile.trim().slice(0, 32)
        : String(currentProfile.defaultLanguageProfile || 'auto'),
    includeTranslations:
      typeof profilePatch.includeTranslations === 'boolean'
        ? profilePatch.includeTranslations
        : typeof currentProfile.includeTranslations === 'boolean'
        ? currentProfile.includeTranslations
        : true,
  };

  const payload = {
    email: existing?.email || email || '',
    plan: existing?.plan || 'free',
    monthlyMinutes: Number(existing?.monthlyMinutes ?? 0),
    topupMinutes: Number(
      existing ? existing?.topupMinutes ?? 0 : welcomeMins
    ),
    totalMinutesUsed: Number(existing?.totalMinutesUsed ?? 0),
    profile: mergedProfile,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await firestoreSet(`users/${uid}`, payload);
  return formatQuotaDoc(uid, email, payload);
}

/**
 * Permanently deletes a user's Firestore usage history, Firestore user profile,
 * AND Firebase Authentication account (Apple Guideline 5.1.1(v) compliant).
 */
export async function deleteUserAccount(uid) {
  const sa = resolveServiceAccount();
  if (!sa) {
    throw new Error('Firebase service account is not configured.');
  }

  // 1. Delete usage subcollection docs
  const usageDocs = await firestoreListDocNames(`users/${uid}/usage`);
  await Promise.all(usageDocs.map((name) => firestoreDeleteFullName(name)));

  // 2. Delete Firestore user document
  await firestoreDelete(`users/${uid}`);

  // 3. Delete Firebase Authentication account via Identity Toolkit Admin REST API
  const token = await getServiceAccountAccessToken();
  const authDelRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${sa.project_id}/accounts:delete`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ localId: uid }),
    }
  );

  if (!authDelRes.ok) {
    const errText = await authDelRes.text();
    throw new Error(`Failed to remove Firebase Auth user (${authDelRes.status}): ${errText}`);
  }
}

export async function recordDeletionRequest({ email, reason }) {
  const nowIso = new Date().toISOString();
  await firestoreAdd('deletion_requests', {
    email: String(email || '').trim().toLowerCase(),
    reason: String(reason || '').trim().slice(0, 500),
    status: 'pending',
    requestedAt: nowIso,
  });
}

// --- Admin Helpers (locked to authorized admin email(s)) ---
const DEFAULT_ADMIN_EMAILS = ['orjidom@yahoo.com'];

export function isAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  const envList = String(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const allowed = envList.length > 0 ? envList : DEFAULT_ADMIN_EMAILS;
  return allowed.includes(normalized);
}

export async function requireAdmin(request) {
  const user = await authenticateRequest(request);
  if (!isAdminEmail(user.email)) {
    const err = new Error('Forbidden: Admin access required.');
    err.status = 403;
    throw err;
  }
  return user;
}

export async function listAllUsers() {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(`${firestoreDocUrl('users')}?pageSize=200`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to list users (${res.status}): ${errText}`);
  }
  const json = await res.json();
  const docs = Array.isArray(json.documents) ? json.documents : [];
  return docs
    .map((doc) => {
      const uid = String(doc.name || '').split('/').pop() || '';
      const data = fromFirestoreDoc(doc);
      return {
        ...formatQuotaDoc(uid, data.email || '', data),
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null,
      };
    })
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export async function adminUpdateUser(uid, patch = {}) {
  if (!uid || typeof uid !== 'string') {
    throw new Error('User UID is required.');
  }
  const existing = await firestoreGet(`users/${uid}`);
  const nowIso = new Date().toISOString();
  const base = existing || {
    email: String(patch.email || ''),
    plan: 'free',
    monthlyMinutes: 0,
    topupMinutes: 0,
    totalMinutesUsed: 0,
    subscriptionProductId: null,
    subscriptionExpiresAt: null,
    subscriptionCanceled: false,
    profile: {
      displayName: '',
      defaultChurch: '',
      defaultLanguageProfile: 'auto',
      includeTranslations: true,
    },
    createdAt: nowIso,
  };

  const currentProfile = base.profile || {};
  const nextProfile = {
    displayName:
      typeof patch.displayName === 'string'
        ? patch.displayName.trim().slice(0, 80)
        : String(currentProfile.displayName || ''),
    defaultChurch:
      typeof patch.defaultChurch === 'string'
        ? patch.defaultChurch.trim().slice(0, 120)
        : String(currentProfile.defaultChurch || ''),
    defaultLanguageProfile:
      typeof patch.defaultLanguageProfile === 'string'
        ? patch.defaultLanguageProfile.trim()
        : String(currentProfile.defaultLanguageProfile || 'auto'),
    includeTranslations:
      typeof patch.includeTranslations === 'boolean'
        ? patch.includeTranslations
        : typeof currentProfile.includeTranslations === 'boolean'
        ? currentProfile.includeTranslations
        : true,
  };

  let monthlyMinutes =
    typeof patch.monthlyMinutes === 'number' && Number.isFinite(patch.monthlyMinutes)
      ? Math.max(0, Number(patch.monthlyMinutes.toFixed(1)))
      : Number(base.monthlyMinutes ?? 0);

  let topupMinutes =
    typeof patch.topupMinutes === 'number' && Number.isFinite(patch.topupMinutes)
      ? Math.max(0, Number(patch.topupMinutes.toFixed(1)))
      : Number(base.topupMinutes ?? 0);

  if (typeof patch.addTopupMinutes === 'number' && Number.isFinite(patch.addTopupMinutes)) {
    topupMinutes = Math.max(0, Number((topupMinutes + patch.addTopupMinutes).toFixed(1)));
  }

  const nextPayload = {
    ...base,
    email: typeof patch.email === 'string' && patch.email.trim() ? patch.email.trim() : base.email || '',
    plan: typeof patch.plan === 'string' && patch.plan.trim() ? patch.plan.trim() : base.plan || 'free',
    monthlyMinutes,
    topupMinutes,
    subscriptionProductId:
      patch.subscriptionProductId !== undefined
        ? patch.subscriptionProductId
        : base.subscriptionProductId || null,
    subscriptionExpiresAt:
      patch.subscriptionExpiresAt !== undefined
        ? patch.subscriptionExpiresAt
        : base.subscriptionExpiresAt || null,
    subscriptionCanceled:
      typeof patch.subscriptionCanceled === 'boolean'
        ? patch.subscriptionCanceled
        : Boolean(base.subscriptionCanceled),
    profile: nextProfile,
    updatedAt: nowIso,
  };

  await firestoreSet(`users/${uid}`, nextPayload);
  return {
    ...formatQuotaDoc(uid, nextPayload.email, nextPayload),
    createdAt: nextPayload.createdAt || null,
    updatedAt: nowIso,
  };
}

export async function updateSystemConfig(patch = {}) {
  const current = await getSystemConfig();
  const next = {
    ...current,
    updatedAt: new Date().toISOString(),
  };

  const numberFields = [
    'freeWelcomeMinutes',
    'proMonthlyMinutes',
    'proYearlyMinutes',
    'churchMonthlyMinutes',
    'proMonthlyNgn',
    'proYearlyNgn',
    'churchMonthlyNgn',
    'pack5hNgn',
    'pack15hNgn',
    'pack40hNgn',
  ];
  const stringFields = [
    'transcriptionModel',
    'structuringModel',
    'maintenanceMessage',
    'proMonthlyPriceLabel',
    'proYearlyPriceLabel',
    'churchMonthlyPriceLabel',
    'pack5hPriceLabel',
    'pack15hPriceLabel',
    'pack40hPriceLabel',
    'paystackCurrency',
    'supportEmail',
    'minAppVersion',
    'iosStoreUrl',
    'androidStoreUrl',
  ];
  const boolFields = ['maintenanceMode', 'paywallEnabled'];

  for (const key of numberFields) {
    if (patch[key] !== undefined && Number.isFinite(Number(patch[key]))) {
      next[key] = Math.max(0, Number(patch[key]));
    }
  }
  for (const key of stringFields) {
    if (typeof patch[key] === 'string') {
      next[key] = patch[key].trim();
    }
  }
  for (const key of boolFields) {
    if (typeof patch[key] === 'boolean') {
      next[key] = patch[key];
    }
  }

  await firestoreSet('system_config/app', next);
  // Immediately refresh in-memory cache
  cachedSystemConfig = next;
  cachedSystemConfigExpiresAt = Date.now() + 60 * 1000;
  return next;
}

// --- Public Read-Only Shared Sermon Links (Firestore: shared_sermons/{shareId}) ---
export async function saveSharedSermon(payload) {
  const shareId =
    crypto.randomBytes(5).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) ||
    `s${Date.now().toString(36)}`;
  const nowIso = new Date().toISOString();

  const doc = {
    shareId,
    title: String(payload.title || 'Sermon Note').slice(0, 180),
    church: String(payload.church || '').slice(0, 120),
    preacher: String(payload.preacher || '').slice(0, 120),
    series: String(payload.series || '').slice(0, 120),
    sermonDate: String(payload.sermonDate || '').slice(0, 32),
    languages: String(payload.languages || '').slice(0, 120),
    summary: String(payload.summary || '').slice(0, 2000),
    keyTakeawaysJson: JSON.stringify(
      Array.isArray(payload.keyTakeaways) ? payload.keyTakeaways.slice(0, 20) : []
    ),
    scripturesJson: JSON.stringify(
      Array.isArray(payload.scriptures) ? payload.scriptures.slice(0, 30) : []
    ),
    actionPointsJson: JSON.stringify(
      Array.isArray(payload.actionPoints) ? payload.actionPoints.slice(0, 20) : []
    ),
    prayerPointsJson: JSON.stringify(
      Array.isArray(payload.prayerPoints) ? payload.prayerPoints.slice(0, 20) : []
    ),
    sharedByUid: String(payload.sharedByUid || ''),
    createdAt: nowIso,
  };

  await firestoreSet(`shared_sermons/${shareId}`, doc);
  return doc;
}

export async function getSharedSermon(shareId) {
  const safeId = String(shareId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  const doc = await firestoreGet(`shared_sermons/${safeId}`);
  if (!doc) return null;

  const safeParse = (raw) => {
    try {
      return JSON.parse(raw || '[]');
    } catch {
      return [];
    }
  };

  return {
    shareId: doc.shareId || safeId,
    title: doc.title || 'Sermon Note',
    church: doc.church || '',
    preacher: doc.preacher || '',
    series: doc.series || '',
    sermonDate: doc.sermonDate || '',
    languages: doc.languages || '',
    summary: doc.summary || '',
    keyTakeaways: safeParse(doc.keyTakeawaysJson),
    scriptures: safeParse(doc.scripturesJson),
    actionPoints: safeParse(doc.actionPointsJson),
    prayerPoints: safeParse(doc.prayerPointsJson),
    createdAt: doc.createdAt || '',
  };
}

// --- Billing & Entitlements (RevenueCat + Paystack) ---
function parseUsdCents(label, fallbackCents) {
  const cleaned = String(label || '').replace(/[^0-9.]/g, '');
  const val = Number(cleaned);
  return Number.isFinite(val) && val > 0 ? Math.round(val * 100) : fallbackCents;
}

export function resolveProductGrant(productId, sysConfig = DEFAULT_SYSTEM_CONFIG) {
  const id = String(productId || '').trim().toLowerCase();
  const proMins = Number(sysConfig.proMonthlyMinutes ?? 900);
  const churchMins = Number(sysConfig.churchMonthlyMinutes ?? 2400);

  if (id.includes('pro_yearly') || id.includes('pro.yearly')) {
    return {
      productId: 'pro_yearly',
      kind: 'subscription',
      plan: 'pro',
      minutes: Number(sysConfig.proYearlyMinutes ?? proMins),
      usdCents: parseUsdCents(sysConfig.proYearlyPriceLabel, 5999),
      ngnKobo: Math.round(Number(sysConfig.proYearlyNgn ?? 45000) * 100),
    };
  }
  if (id.includes('pro_monthly') || id.includes('pro.monthly')) {
    return {
      productId: 'pro_monthly',
      kind: 'subscription',
      plan: 'pro',
      minutes: proMins,
      usdCents: parseUsdCents(sysConfig.proMonthlyPriceLabel, 699),
      ngnKobo: Math.round(Number(sysConfig.proMonthlyNgn ?? 4500) * 100),
    };
  }
  if (id.includes('church')) {
    return {
      productId: 'church_monthly',
      kind: 'subscription',
      plan: 'church',
      minutes: churchMins,
      usdCents: parseUsdCents(sysConfig.churchMonthlyPriceLabel, 3900),
      ngnKobo: Math.round(Number(sysConfig.churchMonthlyNgn ?? 25000) * 100),
    };
  }
  if (id.includes('pack_5h') || id.includes('5h')) {
    return {
      productId: 'pack_5h',
      kind: 'credit_pack',
      plan: null,
      minutes: 300,
      usdCents: parseUsdCents(sysConfig.pack5hPriceLabel, 499),
      ngnKobo: Math.round(Number(sysConfig.pack5hNgn ?? 3000) * 100),
    };
  }
  if (id.includes('pack_15h') || id.includes('15h')) {
    return {
      productId: 'pack_15h',
      kind: 'credit_pack',
      plan: null,
      minutes: 900,
      usdCents: parseUsdCents(sysConfig.pack15hPriceLabel, 1199),
      ngnKobo: Math.round(Number(sysConfig.pack15hNgn ?? 7500) * 100),
    };
  }
  if (id.includes('pack_40h') || id.includes('40h')) {
    return {
      productId: 'pack_40h',
      kind: 'credit_pack',
      plan: null,
      minutes: 2400,
      usdCents: parseUsdCents(sysConfig.pack40hPriceLabel, 2499),
      ngnKobo: Math.round(Number(sysConfig.pack40hNgn ?? 16000) * 100),
    };
  }
  return null;
}

/**
 * Idempotently applies a verified RevenueCat or Paystack billing event to Firestore.
 * Uses `billing_events/{eventId}` to prevent double-crediting on webhook retries.
 */
export async function applyBillingEvent({
  eventId,
  uid,
  email = '',
  action, // 'subscription_active' | 'subscription_canceled' | 'credit_pack' | 'subscription_expired'
  plan = 'free',
  minutes = 0,
  provider = 'unknown',
  productId = '',
  expiresAt = null,
}) {
  const safeEventId = String(eventId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!safeEventId || !uid) {
    throw new Error('Missing eventId or uid for billing event.');
  }

  // Deduplicate webhook retries
  const alreadyProcessed = await firestoreGet(`billing_events/${safeEventId}`);
  if (alreadyProcessed) {
    return { deduplicated: true };
  }

  const nowIso = new Date().toISOString();
  const existing = await firestoreGet(`users/${uid}`);
  const base = existing || {
    email,
    plan: 'free',
    monthlyMinutes: 0,
    topupMinutes: 0,
    totalMinutesUsed: 0,
    subscriptionProductId: null,
    subscriptionExpiresAt: null,
    subscriptionCanceled: false,
    profile: {
      displayName: '',
      defaultChurch: '',
      defaultLanguageProfile: 'auto',
      includeTranslations: true,
    },
    createdAt: nowIso,
  };

  let nextPlan = base.plan || 'free';
  let nextMonthly = Math.max(0, Number(base.monthlyMinutes ?? 0));
  let nextTopup = Math.max(0, Number(base.topupMinutes ?? 0));
  let nextSubProductId = base.subscriptionProductId || null;
  let nextSubExpiresAt = base.subscriptionExpiresAt || null;
  let nextSubCanceled = Boolean(base.subscriptionCanceled);

  if (action === 'subscription_active') {
    nextPlan = plan || 'pro';
    nextMonthly = Math.max(0, Number(minutes || 0));
    nextSubProductId = productId || nextSubProductId;
    nextSubExpiresAt = expiresAt || nextSubExpiresAt;
    nextSubCanceled = false;
  } else if (action === 'subscription_canceled') {
    // User canceled auto-renewal; keep remaining monthly minutes until expiresAt,
    // but unlock Paywall buttons so they can re-subscribe anytime.
    nextSubCanceled = true;
    if (expiresAt) {
      nextSubExpiresAt = expiresAt;
    }
  } else if (action === 'credit_pack') {
    nextTopup = Number((nextTopup + Math.max(0, Number(minutes || 0))).toFixed(1));
  } else if (action === 'subscription_expired') {
    nextPlan = 'free';
    nextMonthly = 0;
    nextSubProductId = null;
    nextSubExpiresAt = null;
    nextSubCanceled = false;
  }

  const updatedUser = {
    ...base,
    email: base.email || email,
    plan: nextPlan,
    monthlyMinutes: nextMonthly,
    topupMinutes: nextTopup,
    subscriptionProductId: nextSubProductId,
    subscriptionExpiresAt: nextSubExpiresAt,
    subscriptionCanceled: nextSubCanceled,
    updatedAt: nowIso,
  };

  await firestoreSet(`users/${uid}`, updatedUser);
  await firestoreSet(`billing_events/${safeEventId}`, {
    uid,
    email: updatedUser.email,
    action,
    plan: nextPlan,
    minutes: Number(minutes || 0),
    provider,
    productId,
    processedAt: nowIso,
  });

  return {
    deduplicated: false,
    quota: formatQuotaDoc(uid, email, updatedUser),
  };
}
