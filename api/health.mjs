import { isFirebaseAdminConfigured } from './_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from './_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

export function GET() {
  return jsonResponse({
    ok: true,
    configured: Boolean((process.env.OPENAI_API_KEY || '').trim()),
    authEnabled: isFirebaseAdminConfigured(),
  });
}
