import {
  isFirebaseAdminConfigured,
  recordDeletionRequest,
} from './_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from './_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

export async function POST(request) {
  try {
    const body = await request.json();
    const email = String(body?.email || '').trim();
    const reason = String(body?.reason || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Please enter a valid account email address.' }, 400);
    }

    if (isFirebaseAdminConfigured()) {
      await recordDeletionRequest({ email, reason });
    }

    return jsonResponse({
      ok: true,
      message:
        'Your account deletion request has been received. Your Firebase authentication record and synced cloud profile will be permanently deleted within 48 hours.',
    });
  } catch (err) {
    return jsonResponse(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to submit deletion request right now.',
      },
      500
    );
  }
}
