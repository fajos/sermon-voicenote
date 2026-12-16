import { Platform } from 'react-native';
import { parseLanguageProfile } from '../constants/languages';
import {
  AppSettings,
  LanguageProfileId,
  StructuredSermonOutput,
} from '../types/sermon';

const DEFAULT_PRODUCTION_API_URL = 'https://sermon-voicenote.vercel.app';

function getApiBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;

  // On deployed web (e.g. Vercel), use same-origin `/api/*` automatically.
  if (Platform.OS === 'web') {
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      return DEFAULT_PRODUCTION_API_URL;
    }
    return '';
  }

  return DEFAULT_PRODUCTION_API_URL;
}

const API_BASE_URL = getApiBaseUrl();

function guessAudioMeta(uri: string): { filename: string; mimeType: string } {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.webm')) return { filename: 'sermon.webm', mimeType: 'audio/webm' };
  if (lower.endsWith('.wav')) return { filename: 'sermon.wav', mimeType: 'audio/wav' };
  if (lower.endsWith('.mp3')) return { filename: 'sermon.mp3', mimeType: 'audio/mpeg' };
  if (lower.endsWith('.ogg')) return { filename: 'sermon.ogg', mimeType: 'audio/ogg' };
  if (lower.endsWith('.caf')) return { filename: 'sermon.m4a', mimeType: 'audio/m4a' };
  return { filename: 'sermon.m4a', mimeType: 'audio/mp4' };
}

async function parseErrorResponse(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // ignore
  }
  return `Unable to reach Sermon Voicenote service (${response.status}).`;
}

export async function transcribeSermonAudio(params: {
  audioUri: string;
  languageProfile: LanguageProfileId;
  previousContext?: string;
}): Promise<string> {
  const { audioUri, languageProfile, previousContext } = params;
  const { primary, secondary } = parseLanguageProfile(languageProfile);
  const formData = new FormData();

  if (Platform.OS === 'web') {
    const audioRes = await fetch(audioUri);
    const blob = await audioRes.blob();
    const mime = blob.type || 'audio/webm';
    const ext =
      mime.includes('mp4') || mime.includes('m4a')
        ? 'm4a'
        : mime.includes('wav')
        ? 'wav'
        : mime.includes('mpeg')
        ? 'mp3'
        : 'webm';
    formData.append('file', blob, `sermon.${ext}`);
  } else {
    const { filename, mimeType } = guessAudioMeta(audioUri);
    formData.append('file', {
      uri: audioUri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);
  }

  formData.append('primaryLabel', primary.name);
  if (secondary) {
    formData.append('secondaryLabel', secondary.name);
  }
  if (primary.isoHint && !secondary) {
    formData.append('isoHint', primary.isoHint);
  }
  if (previousContext?.trim()) {
    formData.append('previousContext', previousContext.trim().slice(-240));
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/transcribe`, {
      method: 'POST',
      body: formData,
    });
  } catch (err) {
    const detail = err instanceof Error ? ` (${err.message})` : '';
    throw new Error(
      `Could not connect to the transcription service${detail}. Check your internet connection or try saving audio offline.`
    );
  }

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as { transcript?: string };
  const transcript = (data.transcript ?? '').trim();
  if (!transcript) {
    throw new Error('Transcription completed with empty text.');
  }
  return transcript;
}

/**
 * Transcribes 1 or more rolling 3-minute audio chunks sequentially,
 * passing the tail of each segment as context to the next so bilingual
 * phrasing and names stay continuous across 60-120+ minute sermons.
 */
export async function transcribeSermonChunks(params: {
  audioUris: string[];
  languageProfile: LanguageProfileId;
  onProgress?: (currentChunk: number, totalChunks: number) => void;
}): Promise<string> {
  const { audioUris, languageProfile, onProgress } = params;
  const validUris = audioUris.filter(Boolean);
  if (validUris.length === 0) {
    throw new Error('No audio recording found to transcribe.');
  }

  const transcripts: string[] = [];
  let previousContext = '';

  for (let i = 0; i < validUris.length; i += 1) {
    onProgress?.(i + 1, validUris.length);
    const segmentText = await transcribeSermonAudio({
      audioUri: validUris[i],
      languageProfile,
      previousContext,
    });
    transcripts.push(segmentText);
    previousContext = segmentText.slice(-240);
  }

  return transcripts.join('\n\n').trim();
}

export async function structureSermonTranscript(params: {
  rawTranscript: string;
  languageProfile: LanguageProfileId;
  metadata?: {
    title?: string;
    church?: string;
    preacher?: string;
    series?: string;
  };
  settings: AppSettings;
}): Promise<StructuredSermonOutput> {
  const { rawTranscript, languageProfile, metadata, settings } = params;
  const { primary, secondary } = parseLanguageProfile(languageProfile);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/structure`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        rawTranscript,
        primaryLabel: primary.name,
        secondaryLabel: secondary?.name ?? '',
        includeTranslations: settings.includeTranslations,
        metadata: metadata ?? {},
      }),
    });
  } catch (err) {
    const detail = err instanceof Error ? ` (${err.message})` : '';
    throw new Error(
      `Could not connect to the note structuring service${detail}. Check your internet connection and try again.`
    );
  }

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  return (await response.json()) as StructuredSermonOutput;
}
