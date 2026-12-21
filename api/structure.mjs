import {
  authenticateRequestOrAnonymousBuyer,
  getSystemConfig,
  isFirebaseAdminConfigured,
} from './_lib/firebaseAdmin.mjs';
import {
  OPENAI_BASE_URL,
  buildStructuringSystemPrompt,
  jsonResponse,
  optionsResponse,
  parseOpenAiError,
  parseStructuredOutput,
} from './_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

export async function POST(request) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'Structuring service is not configured yet. Add OPENAI_API_KEY in Vercel Environment Variables.',
      },
      503
    );
  }

  const sysConfig = await getSystemConfig();
  if (sysConfig.maintenanceMode) {
    return jsonResponse(
      {
        error:
          sysConfig.maintenanceMessage ||
          'Sermon Voicenote is undergoing brief maintenance. Please try again shortly.',
      },
      503
    );
  }

  if (isFirebaseAdminConfigured()) {
    try {
      await authenticateRequestOrAnonymousBuyer(request);
    } catch (err) {
      const status = err && typeof err.status === 'number' ? err.status : 401;
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Authentication required.' },
        status
      );
    }
  }

  try {
    const body = await request.json();
    const {
      rawTranscript,
      primaryLabel = 'Auto-Detect',
      secondaryLabel = '',
      includeTranslations = true,
      metadata = {},
    } = body || {};

    if (!rawTranscript || typeof rawTranscript !== 'string' || !rawTranscript.trim()) {
      return jsonResponse({ error: 'rawTranscript is required.' }, 400);
    }

    const model =
      String(sysConfig.structuringModel || '').trim() ||
      process.env.OPENAI_STRUCTURING_MODEL ||
      'gpt-6.1-terra';
    const systemPrompt = buildStructuringSystemPrompt({
      primaryLabel,
      secondaryLabel: secondaryLabel || null,
      includeTranslations: Boolean(includeTranslations),
    });

    const contextLines = [
      metadata.title ? `Existing Title: ${metadata.title}` : '',
      metadata.church ? `Church: ${metadata.church}` : '',
      metadata.preacher ? `Preacher: ${metadata.preacher}` : '',
      metadata.series ? `Series: ${metadata.series}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const langLine = secondaryLabel
      ? `${primaryLabel} + ${secondaryLabel} (Mixed)`
      : primaryLabel;

    const userPrompt = [
      contextLines ? `Context:\n${contextLines}\n` : '',
      `Selected Languages: ${langLine}`,
      '',
      'Raw Sermon Transcript:',
      rawTranscript.trim(),
    ].join('\n');

    const upstream = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      return jsonResponse({ error: await parseOpenAiError(upstream) }, 502);
    }

    const data = await upstream.json();
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return jsonResponse(
        { error: 'Structuring service returned an empty response.' },
        502
      );
    }

    return jsonResponse(parseStructuredOutput(content, rawTranscript.trim()));
  } catch (err) {
    return jsonResponse(
      {
        error:
          err instanceof Error ? err.message : 'Unable to structure sermon notes.',
      },
      500
    );
  }
}
