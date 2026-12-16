import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import multer from 'multer';

const app = express();
const PORT = Number(process.env.PORT || 8787);
import {
  OPENAI_BASE_URL,
  buildStructuringSystemPrompt,
  buildTranscriptionPrompt,
  parseOpenAiError,
  parseStructuredOutput,
} from '../api/_lib/prompts.mjs';

const TRANSCRIPTION_MODEL =
  process.env.OPENAI_TRANSCRIPTION_MODEL || 'gpt-transcribe';
const STRUCTURING_MODEL =
  process.env.OPENAI_STRUCTURING_MODEL || 'gpt-6.1-terra';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max per sermon upload
  },
});

app.use(cors());
app.use(express.json({ limit: '5mb' }));

function requireApiKey(res) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({
      error:
        'Transcription service is not configured yet. Please set OPENAI_API_KEY on the server.',
    });
    return null;
  }
  return apiKey;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    configured: Boolean((process.env.OPENAI_API_KEY || '').trim()),
  });
});

app.post('/api/transcribe', upload.single('file'), async (req, res) => {
  const apiKey = requireApiKey(res);
  if (!apiKey) return;

  if (!req.file) {
    res.status(400).json({ error: 'Audio file is required.' });
    return;
  }

  try {
    const primaryLabel = String(req.body.primaryLabel || 'Auto-Detect');
    const secondaryLabel = String(req.body.secondaryLabel || '');
    const isoHint = String(req.body.isoHint || '').trim();
    const previousContext = String(req.body.previousContext || '').trim();

    const prompt = buildTranscriptionPrompt({
      primaryLabel,
      secondaryLabel: secondaryLabel || null,
      previousContext,
    });

    const formData = new FormData();
    const blob = new Blob([req.file.buffer], {
      type: req.file.mimetype || 'audio/mp4',
    });
    formData.append('file', blob, req.file.originalname || 'sermon.m4a');
    formData.append('model', TRANSCRIPTION_MODEL);
    formData.append('prompt', prompt);
    formData.append('response_format', 'json');

    // Only pass ISO hint for single-language recordings so bilingual code-switching stays natural
    if (isoHint && !secondaryLabel) {
      formData.append('language', isoHint);
    }

    const upstream = await fetch(`${OPENAI_BASE_URL}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    });

    if (!upstream.ok) {
      const message = await parseOpenAiError(upstream);
      res.status(502).json({ error: message });
      return;
    }

    const data = await upstream.json();
    const transcript = (data.text || '').trim();
    if (!transcript) {
      res.status(502).json({ error: 'Transcription returned empty text.' });
      return;
    }

    res.json({ transcript });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error ? err.message : 'Unable to transcribe audio.',
    });
  }
});

app.post('/api/structure', async (req, res) => {
  const apiKey = requireApiKey(res);
  if (!apiKey) return;

  const {
    rawTranscript,
    primaryLabel = 'Auto-Detect',
    secondaryLabel = '',
    includeTranslations = true,
    metadata = {},
  } = req.body || {};

  if (!rawTranscript || typeof rawTranscript !== 'string' || !rawTranscript.trim()) {
    res.status(400).json({ error: 'rawTranscript is required.' });
    return;
  }

  try {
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
        model: STRUCTURING_MODEL,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      const message = await parseOpenAiError(upstream);
      res.status(502).json({ error: message });
      return;
    }

    const data = await upstream.json();
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      res.status(502).json({ error: 'Structuring service returned an empty response.' });
      return;
    }

    const structured = parseStructuredOutput(content, rawTranscript.trim());
    res.json(structured);
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error ? err.message : 'Unable to structure sermon notes.',
    });
  }
});

app.listen(PORT, () => {
  console.log(`Sermon Voicenote backend listening on http://localhost:${PORT}`);
});
