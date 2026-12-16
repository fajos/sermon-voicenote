import {
  OPENAI_BASE_URL,
  buildTranscriptionPrompt,
  jsonResponse,
  optionsResponse,
  parseOpenAiError,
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
          'Transcription service is not configured yet. Add OPENAI_API_KEY in Vercel Environment Variables.',
      },
      503
    );
  }

  try {
    const incoming = await request.formData();
    const file = incoming.get('file');
    if (!file || typeof file === 'string') {
      return jsonResponse({ error: 'Audio file is required.' }, 400);
    }

    const primaryLabel = String(incoming.get('primaryLabel') || 'Auto-Detect');
    const secondaryLabel = String(incoming.get('secondaryLabel') || '');
    const isoHint = String(incoming.get('isoHint') || '').trim();
    const previousContext = String(incoming.get('previousContext') || '').trim();

    const model = process.env.OPENAI_TRANSCRIPTION_MODEL || 'gpt-transcribe';
    const prompt = buildTranscriptionPrompt({
      primaryLabel,
      secondaryLabel: secondaryLabel || null,
      previousContext,
    });

    const upstreamForm = new FormData();
    upstreamForm.append('file', file, file.name || 'sermon.m4a');
    upstreamForm.append('model', model);
    upstreamForm.append('prompt', prompt);
    upstreamForm.append('response_format', 'json');

    if (isoHint && !secondaryLabel) {
      upstreamForm.append('language', isoHint);
    }

    const upstream = await fetch(`${OPENAI_BASE_URL}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: upstreamForm,
    });

    if (!upstream.ok) {
      return jsonResponse({ error: await parseOpenAiError(upstream) }, 502);
    }

    const data = await upstream.json();
    const transcript = (data.text || '').trim();
    if (!transcript) {
      return jsonResponse({ error: 'Transcription returned empty text.' }, 502);
    }

    return jsonResponse({ transcript });
  } catch (err) {
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : 'Unable to transcribe audio.',
      },
      500
    );
  }
}
