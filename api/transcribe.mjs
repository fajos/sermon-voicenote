import {
  authenticateRequestOrAnonymousBuyer,
  deductUserMinutes,
  getOrCreateUserQuota,
  getSystemConfig,
  isFirebaseAdminConfigured,
} from './_lib/firebaseAdmin.mjs';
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

function ensureAudioFilename(originalName, mimeType) {
  const name = String(originalName || '').trim();
  if (/\.(m4a|mp4|mp3|mpeg|mpga|wav|webm|ogg|flac)$/i.test(name)) {
    return name;
  }
  const mime = String(mimeType || '').toLowerCase();
  if (mime.includes('webm')) return 'sermon.webm';
  if (mime.includes('wav')) return 'sermon.wav';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'sermon.mp3';
  if (mime.includes('ogg')) return 'sermon.ogg';
  return 'sermon.m4a';
}

function estimateChunkMinutes(byteLength, mimeType, reportedDurationSec) {
  const parsedSec = Number(reportedDurationSec || 0);
  if (Number.isFinite(parsedSec) && parsedSec > 0) {
    return Math.max(0.5, Math.min(10, parsedSec / 60));
  }
  // Fallback estimate from compressed bitrate (~16 KB/sec for m4a/mp3/webm, ~32 KB/sec for 16kHz mono wav)
  const bytesPerSec = String(mimeType || '').includes('wav') ? 32000 : 16000;
  const estSec = byteLength / bytesPerSec;
  return Math.max(0.5, Math.min(10, estSec / 60));
}

async function callOpenAiTranscribe({
  apiKey,
  audioBuffer,
  mimeType,
  filename,
  model,
  prompt,
  language,
}) {
  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: mimeType || 'audio/mp4' });
  form.append('file', blob, filename);
  form.append('model', model);
  form.append('response_format', 'json');
  if (prompt) {
    form.append('prompt', prompt);
  }
  if (language) {
    form.append('language', language);
  }

  return fetch(`${OPENAI_BASE_URL}/audio/transcriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });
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

  let authedUser = null;
  if (isFirebaseAdminConfigured()) {
    try {
      authedUser = await authenticateRequestOrAnonymousBuyer(request);
      const quota = await getOrCreateUserQuota(authedUser.uid, authedUser.email);
      if (quota.remainingMinutes <= 0) {
        return jsonResponse(
          {
            error:
              'You have used all your sermon transcription minutes. Upgrade to Pro or buy a credit pack in Account to continue.',
            code: 'QUOTA_EXCEEDED',
            quota,
          },
          402
        );
      }
    } catch (err) {
      const status = err && typeof err.status === 'number' ? err.status : 401;
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Authentication required.' },
        status
      );
    }
  }

  try {
    const incoming = await request.formData();
    const file = incoming.get('file');
    if (!file || typeof file === 'string') {
      return jsonResponse({ error: 'Audio file is required.' }, 400);
    }

    const audioBuffer = await file.arrayBuffer();
    if (!audioBuffer || audioBuffer.byteLength === 0) {
      return jsonResponse(
        {
          error:
            'Recorded audio file is empty (0 bytes). Please check microphone permissions and try again.',
        },
        400
      );
    }

    const primaryLabel = String(incoming.get('primaryLabel') || 'Auto-Detect');
    const secondaryLabel = String(incoming.get('secondaryLabel') || '');
    const isoHint = String(incoming.get('isoHint') || '').trim();
    const previousContext = String(incoming.get('previousContext') || '').trim();
    const durationSec = incoming.get('durationSec');

    const model =
      String(sysConfig.transcriptionModel || '').trim() ||
      process.env.OPENAI_TRANSCRIPTION_MODEL ||
      'gpt-transcribe';
    const filename = ensureAudioFilename(file.name, file.type);
    const mimeType = file.type || 'audio/mp4';
    const prompt = buildTranscriptionPrompt({
      primaryLabel,
      secondaryLabel: secondaryLabel || null,
      previousContext,
    });
    const language = isoHint && !secondaryLabel ? isoHint : '';

    let upstream = await callOpenAiTranscribe({
      apiKey,
      audioBuffer,
      mimeType,
      filename,
      model,
      prompt,
      language,
    });

    if (!upstream.ok) {
      return jsonResponse({ error: await parseOpenAiError(upstream) }, 502);
    }

    let data = await upstream.json();
    let transcript = (data.text || '').trim();

    if (!transcript && (prompt || language)) {
      const retry = await callOpenAiTranscribe({
        apiKey,
        audioBuffer,
        mimeType,
        filename,
        model,
        prompt: '',
        language: '',
      });
      if (retry.ok) {
        data = await retry.json();
        transcript = (data.text || '').trim();
      }
    }

    let updatedQuota = null;
    if (authedUser) {
      const minutesBilled = estimateChunkMinutes(
        audioBuffer.byteLength,
        mimeType,
        durationSec
      );
      updatedQuota = await deductUserMinutes(
        authedUser.uid,
        authedUser.email,
        minutesBilled,
        {
          bytes: audioBuffer.byteLength,
          language: secondaryLabel
            ? `${primaryLabel}+${secondaryLabel}`
            : primaryLabel,
        }
      );
    }

    return jsonResponse({
      transcript,
      empty: !transcript,
      bytes: audioBuffer.byteLength,
      quota: updatedQuota,
    });
  } catch (err) {
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : 'Unable to transcribe audio.',
      },
      500
    );
  }
}
