import {
  getSystemConfig,
  pickPublicSystemConfig,
} from './_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from './_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

export async function GET() {
  try {
    const config = await getSystemConfig();
    return jsonResponse({
      ok: true,
      config: pickPublicSystemConfig(config),
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to load config.' },
      500
    );
  }
}
