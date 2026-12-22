import {
  authenticateRequest,
  authenticateRequestOrAnonymousBuyer,
  deleteUserAccount,
  getOrCreateUserQuota,
  isFirebaseAdminConfigured,
  syncSubscriptionMetadata,
  updateUserProfile,
} from './_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from './_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

export async function GET(request) {
  if (!isFirebaseAdminConfigured()) {
    return jsonResponse({
      authEnabled: false,
      quota: null,
    });
  }

  try {
    const user = await authenticateRequestOrAnonymousBuyer(request);
    const quota = await getOrCreateUserQuota(user.uid, user.email);
    return jsonResponse({
      authEnabled: true,
      quota,
    });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to load account.' },
      status
    );
  }
}

export async function PUT(request) {
  if (!isFirebaseAdminConfigured()) {
    return jsonResponse({
      authEnabled: false,
      quota: null,
    });
  }

  try {
    const user = await authenticateRequest(request);
    const body = await request.json();
    const quota = body?.subscriptionSync
      ? await syncSubscriptionMetadata(user.uid, user.email, body.subscriptionSync)
      : await updateUserProfile(user.uid, user.email, body?.profile || body);
    return jsonResponse({
      authEnabled: true,
      quota,
    });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to sync profile.' },
      status
    );
  }
}

export async function DELETE(request) {
  if (!isFirebaseAdminConfigured()) {
    return jsonResponse({ error: 'Account service is not configured.' }, 503);
  }

  try {
    const user = await authenticateRequest(request);
    await deleteUserAccount(user.uid);
    return jsonResponse({
      ok: true,
      deleted: true,
    });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to delete account.' },
      status
    );
  }
}
