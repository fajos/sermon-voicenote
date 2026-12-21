import {
  authenticateRequest,
  getOrCreateUserQuota,
  isFirebaseAdminConfigured,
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
    const user = await authenticateRequest(request);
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
