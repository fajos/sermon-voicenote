import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

export const FREE_WELCOME_MINUTES = Number(
  process.env.FREE_WELCOME_MINUTES || 90
);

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
    return Boolean(resolveServiceAccount());
  } catch {
    return false;
  }
}

function getFirebaseApp() {
  const existing = getApps();
  if (existing.length > 0) return existing[0];

  const serviceAccount = resolveServiceAccount();
  if (!serviceAccount) {
    throw new Error('Firebase Admin credentials are not configured on the server.');
  }

  return initializeApp({
    credential: cert(serviceAccount),
  });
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

  try {
    const app = getFirebaseApp();
    const decoded = await getAuth(app).verifyIdToken(match[1].trim());
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      name: decoded.name || '',
    };
  } catch {
    const err = new Error('Your session expired. Please sign in again.');
    err.status = 401;
    throw err;
  }
}

function formatQuotaDoc(uid, email, data) {
  const monthlyMinutes = Math.max(0, Number(data?.monthlyMinutes ?? 0));
  const topupMinutes = Math.max(0, Number(data?.topupMinutes ?? 0));
  const totalMinutesUsed = Math.max(0, Number(data?.totalMinutesUsed ?? 0));
  return {
    uid,
    email: data?.email || email || '',
    plan: data?.plan || 'free',
    monthlyMinutes: Number(monthlyMinutes.toFixed(1)),
    topupMinutes: Number(topupMinutes.toFixed(1)),
    remainingMinutes: Number((monthlyMinutes + topupMinutes).toFixed(1)),
    totalMinutesUsed: Number(totalMinutesUsed.toFixed(1)),
  };
}

export async function getOrCreateUserQuota(uid, email = '') {
  const app = getFirebaseApp();
  const db = getFirestore(app);
  const userRef = db.collection('users').doc(uid);

  const snap = await userRef.get();
  if (snap.exists) {
    return formatQuotaDoc(uid, email, snap.data());
  }

  const initial = {
    email,
    plan: 'free',
    monthlyMinutes: 0,
    topupMinutes: FREE_WELCOME_MINUTES,
    totalMinutesUsed: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await userRef.set(initial);
  return formatQuotaDoc(uid, email, {
    ...initial,
    monthlyMinutes: 0,
    topupMinutes: FREE_WELCOME_MINUTES,
    totalMinutesUsed: 0,
  });
}

export async function deductUserMinutes(uid, email, minutesToDeduct, meta = {}) {
  const app = getFirebaseApp();
  const db = getFirestore(app);
  const userRef = db.collection('users').doc(uid);
  const usageRef = userRef.collection('usage').doc();

  const amount = Math.max(0.5, Math.ceil(minutesToDeduct * 2) / 2);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const data = snap.exists
      ? snap.data()
      : {
          email,
          plan: 'free',
          monthlyMinutes: 0,
          topupMinutes: FREE_WELCOME_MINUTES,
          totalMinutesUsed: 0,
        };

    let monthly = Math.max(0, Number(data.monthlyMinutes ?? 0));
    let topup = Math.max(0, Number(data.topupMinutes ?? 0));
    const usedSoFar = Math.max(0, Number(data.totalMinutesUsed ?? 0));

    // Deduct from monthly allowance first, then spill into non-expiring top-up credits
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
      email: data.email || email,
      plan: data.plan || 'free',
      monthlyMinutes: Number(monthly.toFixed(1)),
      topupMinutes: Number(topup.toFixed(1)),
      totalMinutesUsed: Number((usedSoFar + amount).toFixed(1)),
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (!snap.exists) {
      nextPayload.createdAt = FieldValue.serverTimestamp();
    }

    tx.set(userRef, nextPayload, { merge: true });
    tx.set(usageRef, {
      minutesCharged: amount,
      bytes: Number(meta.bytes || 0),
      language: String(meta.language || ''),
      createdAt: FieldValue.serverTimestamp(),
    });

    return formatQuotaDoc(uid, email, nextPayload);
  });
}
