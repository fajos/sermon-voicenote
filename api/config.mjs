import {
  getSystemConfig,
  isFirebaseAdminConfigured,
  pickPublicSystemConfig,
} from './_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from './_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

const SUPPORTED_TRANSLATIONS = new Set(['web', 'kjv', 'bbe', 'asv', 'oeb-us']);

async function handleBibleLookup(url) {
  const rawRef = (url.searchParams.get('ref') || '').trim();
  const requestedTrans = (url.searchParams.get('translation') || 'web')
    .trim()
    .toLowerCase();
  const translation = SUPPORTED_TRANSLATIONS.has(requestedTrans)
    ? requestedTrans
    : 'web';

  if (!rawRef) {
    return jsonResponse({ error: 'Scripture reference is required.' }, 400);
  }

  const normalizedRef = rawRef.replace(/[–—]/g, '-');
  const upstream = await fetch(
    `https://bible-api.com/${encodeURIComponent(normalizedRef)}?translation=${translation}`
  );
  if (!upstream.ok) {
    return jsonResponse(
      { error: `Could not find "${rawRef}" in Bible library.` },
      404
    );
  }
  const data = await upstream.json();
  const text = String(data.text || '').trim();
  if (!text) {
    return jsonResponse({ error: `No verse text found for "${rawRef}".` }, 404);
  }

  return jsonResponse({
    ok: true,
    reference: data.reference || rawRef,
    translation: data.translation_name || translation.toUpperCase(),
    translationId: translation,
    text,
    verses: Array.isArray(data.verses)
      ? data.verses.map((v) => ({
          book: v.book_name,
          chapter: v.chapter,
          verse: v.verse,
          text: String(v.text || '').trim(),
        }))
      : [],
  });
}

export async function GET(request) {
  const url = new URL(request.url);
  const action = (url.searchParams.get('action') || '').trim().toLowerCase();

  if (action === 'health') {
    return jsonResponse({
      ok: true,
      configured: Boolean((process.env.OPENAI_API_KEY || '').trim()),
      authEnabled: isFirebaseAdminConfigured(),
    });
  }

  if (action === 'bible') {
    try {
      return await handleBibleLookup(url);
    } catch (err) {
      return jsonResponse(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Unable to fetch Bible verse right now.',
        },
        502
      );
    }
  }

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
