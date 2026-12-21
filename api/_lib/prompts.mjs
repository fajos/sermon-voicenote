export const OPENAI_BASE_URL = 'https://api.openai.com/v1';

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-RC-App-User-Id',
};

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS,
    },
  });
}

export function optionsResponse() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function parseOpenAiError(response) {
  try {
    const data = await response.json();
    if (data?.error?.message) return data.error.message;
  } catch {
    // ignore
  }
  return `AI service error (${response.status} ${response.statusText})`;
}

export function buildTranscriptionPrompt({
  primaryLabel,
  secondaryLabel,
  previousContext,
}) {
  let base;
  if (primaryLabel === 'Auto-Detect' && !secondaryLabel) {
    base =
      'Multilingual Christian sermon. Transcribe every spoken language faithfully as spoken without skipping code-switched phrases. Preserve authentic spelling, accents, and diacritics (e.g., Yorùbá ẹ/ọ/ṣ, French/Spanish/German accents), Bible book names, and theological terms.';
  } else if (secondaryLabel) {
    base = `Christian sermon delivered in a natural mix of ${primaryLabel} and ${secondaryLabel} (bilingual code-switching). Transcribe both ${primaryLabel} and ${secondaryLabel} faithfully as spoken without forcing translation during transcription. Preserve accurate orthography, accents, and diacritics (including Yorùbá tonal/subdot marks like ẹ, ọ, ṣ where applicable), Bible references, and speaker quotes.`;
  } else {
    base = `Christian sermon and Bible teaching delivered in ${primaryLabel}. Preserve accurate spelling, accents, and diacritics for ${primaryLabel}, along with Bible book names, chapter/verse numbers, and speaker quotes.`;
  }

  const tail = String(previousContext || '').trim().slice(-240);
  if (tail) {
    return `${base}\nContinuing immediately after: "${tail}"`;
  }
  return base;
}

export function buildStructuringSystemPrompt({
  primaryLabel,
  secondaryLabel,
  includeTranslations,
}) {
  const langContext = secondaryLabel
    ? `The sermon code-switches between ${primaryLabel} and ${secondaryLabel}. Preserve authentic ${secondaryLabel} and ${primaryLabel} expressions, prayers, and proverbs with accurate spelling and diacritics.`
    : primaryLabel === 'Auto-Detect'
    ? 'The sermon may be in any language or a multilingual mix. Detect all spoken languages and preserve original-language expressions faithfully with accurate accents and diacritics.'
    : `The sermon is delivered in ${primaryLabel}. Write structured notes clearly in ${primaryLabel} (preserving any quoted phrases from other languages faithfully).`;

  const translationRule = includeTranslations
    ? `When code-switched phrases from another language appear in your takeaways, summary, or prayer points, keep the original phrase intact with accurate diacritics/accents and include a brief parenthetical translation in ${
        primaryLabel === 'Auto-Detect' ? 'the primary sermon language' : primaryLabel
      }.`
    : 'Keep original-language phrases intact with accurate diacritics/accents without inserting parenthetical translations unless necessary for clarity.';

  // Intentionally omits re-echoing the entire transcript to keep 60-120+ min sermons
  // fast (<10s, well within serverless timeouts) and ~85% cheaper in output tokens.
  return [
    'You are an expert multilingual Christian sermon note-taker and editor fluent in world languages including English, French, Spanish, German, Portuguese, Yorùbá, Igbo, Hausa, Nigerian Pidgin, Swahili, Twi, Arabic, Chinese, Korean, Italian, Dutch, and more.',
    langContext,
    translationRule,
    'Return ONLY a valid JSON object with this exact shape:',
    '{',
    '  "title": "Concise, memorable sermon title (3-10 words)",',
    '  "summary": "2-4 sentence summary capturing the core message",',
    '  "keyTakeaways": ["4 to 8 crisp, actionable takeaways covering the full sermon"],',
    '  "scriptures": [{ "reference": "Book Chapter:Verse", "context": "How the preacher applied it", "quote": "Optional brief quote if spoken" }],',
    '  "actionPoints": ["2 to 5 practical weekly applications"],',
    '  "prayerPoints": ["2 to 5 prayers or declarations from the message"],',
    '  "detectedLanguages": ["English", "Yorùbá"]',
    '}',
    'Do not include the full transcript in the JSON response. Do not fabricate Bible verses that were not mentioned or clearly referenced in the transcript. If none were mentioned, return an empty array for scriptures.',
  ].join('\n');
}

export function parseStructuredOutput(jsonText, fallbackTranscript) {
  const cleanedJson = jsonText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleanedJson);

  const scriptures = Array.isArray(parsed.scriptures)
    ? parsed.scriptures
        .filter((s) => s && typeof s.reference === 'string')
        .map((s) => ({
          reference: s.reference.trim(),
          context: typeof s.context === 'string' ? s.context.trim() : '',
          quote:
            typeof s.quote === 'string' && s.quote.trim()
              ? s.quote.trim()
              : undefined,
        }))
    : [];

  const toList = (val) =>
    Array.isArray(val)
      ? val
          .filter((item) => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  return {
    title:
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim()
        : 'Untitled Sermon Note',
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    cleanedTranscript:
      typeof parsed.cleanedTranscript === 'string' &&
      parsed.cleanedTranscript.trim()
        ? parsed.cleanedTranscript.trim()
        : fallbackTranscript,
    keyTakeaways: toList(parsed.keyTakeaways),
    scriptures,
    actionPoints: toList(parsed.actionPoints),
    prayerPoints: toList(parsed.prayerPoints),
    detectedLanguages: toList(parsed.detectedLanguages),
  };
}
