import { Platform } from 'react-native';
import { formatLanguageProfileLabel, parseLanguageProfile } from '../constants/languages';
import {
  AppSettings,
  LanguageProfileId,
  SermonNote,
  StructuredSermonOutput,
} from '../types/sermon';
import { appendAudioToFormData } from './audioUpload';
import { getCurrentIdToken } from './firebase';
import { getAnonymousPurchaseUserId } from './rcIdentity';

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

export interface UserProfile {
  displayName: string;
  defaultChurch: string;
  defaultLanguageProfile: LanguageProfileId;
  includeTranslations: boolean;
}

export interface UserQuota {
  uid: string;
  email: string;
  plan: 'free' | 'pro' | 'church' | string;
  monthlyMinutes: number;
  topupMinutes: number;
  remainingMinutes: number;
  totalMinutesUsed: number;
  subscriptionProductId?: string | null;
  subscriptionExpiresAt?: string | null;
  subscriptionCanceled?: boolean;
  profile?: UserProfile;
}

export interface AccountStatusResponse {
  authEnabled: boolean;
  quota: UserQuota | null;
}

export interface RemoteSystemConfig {
  freeWelcomeMinutes: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  paywallEnabled: boolean;
  proMonthlyPriceLabel: string;
  proMonthlyMinutes: number;
  proYearlyPriceLabel: string;
  proYearlyMinutes: number;
  churchMonthlyPriceLabel: string;
  churchMonthlyMinutes: number;
  pack5hPriceLabel: string;
  pack15hPriceLabel: string;
  pack40hPriceLabel: string;
  paystackCurrency?: string;
  proMonthlyNgn?: number;
  proYearlyNgn?: number;
  churchMonthlyNgn?: number;
  pack5hNgn?: number;
  pack15hNgn?: number;
  pack40hNgn?: number;
  supportEmail: string;
  minAppVersion: string;
  iosStoreUrl?: string;
  androidStoreUrl?: string;
}

export async function fetchRemoteSystemConfig(): Promise<RemoteSystemConfig | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/config`);
    if (!response.ok) return null;
    const data = (await response.json()) as { config?: RemoteSystemConfig };
    return data.config ?? null;
  } catch {
    return null;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await getCurrentIdToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  const anonId = await getAnonymousPurchaseUserId();
  return anonId ? { 'X-RC-App-User-Id': anonId } : {};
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

export async function fetchAccountStatus(): Promise<AccountStatusResponse> {
  const headers = await getAuthHeaders();
  const response = await fetch(`${API_BASE_URL}/api/account`, {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      return { authEnabled: true, quota: null };
    }
    throw new Error(await parseErrorResponse(response));
  }

  return (await response.json()) as AccountStatusResponse;
}

export async function syncUserProfile(
  profile: Partial<UserProfile>
): Promise<UserQuota | null> {
  const authHeaders = await getAuthHeaders();
  if (!authHeaders.Authorization) return null;

  const response = await fetch(`${API_BASE_URL}/api/account`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({ profile }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as AccountStatusResponse;
  return data.quota ?? null;
}

export async function deleteMyAccount(): Promise<void> {
  const authHeaders = await getAuthHeaders();
  if (!authHeaders.Authorization) {
    throw new Error('Please sign in first to delete your account.');
  }

  const response = await fetch(`${API_BASE_URL}/api/account`, {
    method: 'DELETE',
    headers: authHeaders,
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }
}

export interface BiblePassageResult {
  reference: string;
  translation: string;
  translationId: string;
  text: string;
  verses: Array<{
    book: string;
    chapter: number;
    verse: number;
    text: string;
  }>;
}

export async function fetchBiblePassage(
  reference: string,
  translation: 'web' | 'kjv' | 'bbe' | 'asv' = 'web'
): Promise<BiblePassageResult> {
  const response = await fetch(
    `${API_BASE_URL}/api/bible?ref=${encodeURIComponent(reference)}&translation=${translation}`
  );
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }
  return (await response.json()) as BiblePassageResult;
}

export async function publishSharedSermonLink(
  sermon: SermonNote
): Promise<{ id: string; url: string }> {
  const languages =
    sermon.detectedLanguages.length > 0
      ? sermon.detectedLanguages.join(' + ')
      : formatLanguageProfileLabel(sermon.languageProfile);

  const response = await fetch(`${API_BASE_URL}/api/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: sermon.title,
      church: sermon.church,
      preacher: sermon.preacher,
      series: sermon.series,
      sermonDate: sermon.sermonDate,
      languages,
      summary: sermon.summary,
      keyTakeaways: sermon.keyTakeaways,
      scriptures: sermon.scriptures,
      actionPoints: sermon.actionPoints,
      prayerPoints: sermon.prayerPoints,
    }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }
  return (await response.json()) as { id: string; url: string };
}

export interface TranscribeChunkResult {
  transcript: string;
  empty: boolean;
  bytes: number;
  quota?: UserQuota | null;
}

export async function transcribeSermonAudio(params: {
  audioUri: string;
  languageProfile: LanguageProfileId;
  previousContext?: string;
}): Promise<TranscribeChunkResult> {
  const { audioUri, languageProfile, previousContext } = params;
  const { primary, secondary } = parseLanguageProfile(languageProfile);
  const formData = new FormData();
  await appendAudioToFormData(formData, audioUri);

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

  const authHeaders = await getAuthHeaders();
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/transcribe`, {
      method: 'POST',
      headers: authHeaders,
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

  const data = (await response.json()) as {
    transcript?: string;
    empty?: boolean;
    bytes?: number;
    quota?: UserQuota | null;
  };
  const transcript = (data.transcript ?? '').trim();
  return {
    transcript,
    empty: Boolean(data.empty) || !transcript,
    bytes: typeof data.bytes === 'number' ? data.bytes : 0,
    quota: data.quota ?? null,
  };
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
  onQuotaUpdate?: (quota: UserQuota) => void;
}): Promise<string> {
  const { audioUris, languageProfile, onProgress, onQuotaUpdate } = params;
  const validUris = audioUris.filter(Boolean);
  if (validUris.length === 0) {
    throw new Error('No audio recording found to transcribe.');
  }

  const transcripts: string[] = [];
  let previousContext = '';
  let totalBytes = 0;

  for (let i = 0; i < validUris.length; i += 1) {
    onProgress?.(i + 1, validUris.length);
    const result = await transcribeSermonAudio({
      audioUri: validUris[i],
      languageProfile,
      previousContext,
    });
    if (result.quota) {
      onQuotaUpdate?.(result.quota);
    }
    totalBytes += result.bytes;
    if (result.transcript) {
      transcripts.push(result.transcript);
      previousContext = result.transcript.slice(-240);
    }
  }

  const combined = transcripts.join('\n\n').trim();
  if (!combined) {
    const kb = Math.round(totalBytes / 1024);
    throw new Error(
      `No speech was detected in the recording (${kb} KB uploaded). Play back the audio preview above to verify your microphone captured clear sound.`
    );
  }

  return combined;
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
  const authHeaders = await getAuthHeaders();

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/structure`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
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

export interface AskMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function buildSingleSermonContext(sermon: SermonNote): string {
  const parts: string[] = [
    `Title: ${sermon.title}`,
    sermon.preacher ? `Preacher: ${sermon.preacher}` : '',
    sermon.church ? `Church: ${sermon.church}` : '',
    sermon.series ? `Series: ${sermon.series}` : '',
    sermon.sermonDate ? `Date: ${sermon.sermonDate}` : '',
    sermon.detectedLanguages.length > 0
      ? `Languages: ${sermon.detectedLanguages.join(', ')}`
      : '',
  ].filter(Boolean);

  if (sermon.summary) {
    parts.push(`\nSummary:\n${sermon.summary}`);
  }
  if (sermon.keyTakeaways.length > 0) {
    parts.push(
      `\nKey Takeaways:\n${sermon.keyTakeaways.map((t) => `- ${t}`).join('\n')}`
    );
  }
  if (sermon.scriptures.length > 0) {
    parts.push(
      `\nScriptures:\n${sermon.scriptures
        .map((s) => `- ${s.reference}${s.context ? `: ${s.context}` : ''}`)
        .join('\n')}`
    );
  }
  if (sermon.actionPoints.length > 0) {
    parts.push(
      `\nAction Points:\n${sermon.actionPoints.map((a) => `- ${a}`).join('\n')}`
    );
  }
  if (sermon.prayerPoints.length > 0) {
    parts.push(
      `\nPrayer Points:\n${sermon.prayerPoints.map((p) => `- ${p}`).join('\n')}`
    );
  }
  if (sermon.personalNotes.trim()) {
    parts.push(`\nPersonal Reflections:\n${sermon.personalNotes.trim()}`);
  }
  const transcript = (sermon.cleanedTranscript || sermon.rawTranscript || '').trim();
  if (transcript) {
    parts.push(`\nTranscript:\n${transcript.slice(0, 18000)}`);
  }

  return parts.join('\n');
}

export function buildLibraryContext(sermons: SermonNote[], question: string): string {
  const tokens = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored = sermons.map((s, idx) => {
    const haystack = [
      s.title,
      s.preacher,
      s.church,
      s.series,
      s.summary,
      s.keyTakeaways.join(' '),
      s.scriptures.map((sc) => `${sc.reference} ${sc.context}`).join(' '),
      s.actionPoints.join(' '),
      s.prayerPoints.join(' '),
      s.personalNotes,
      (s.cleanedTranscript || s.rawTranscript).slice(0, 2500),
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) {
        score += 2;
      }
    }
    // Slight recency boost so broad questions favor recent sermons
    const recencyBoost = Math.max(0, 1 - idx * 0.05);
    return { sermon: s, score: score + recencyBoost };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 10).map((entry) => entry.sermon);

  return top
    .map((s, idx) => {
      const lines = [
        `--- SERMON ${idx + 1}: ${s.title} (${s.sermonDate}) ---`,
        [s.preacher && `Preacher: ${s.preacher}`, s.church && `Church: ${s.church}`, s.series && `Series: ${s.series}`]
          .filter(Boolean)
          .join(' | '),
        s.summary ? `Summary: ${s.summary}` : '',
        s.keyTakeaways.length > 0
          ? `Key Takeaways: ${s.keyTakeaways.join(' ; ')}`
          : '',
        s.scriptures.length > 0
          ? `Scriptures: ${s.scriptures.map((sc) => sc.reference).join(', ')}`
          : '',
        s.actionPoints.length > 0
          ? `Action Points: ${s.actionPoints.join(' ; ')}`
          : '',
        s.prayerPoints.length > 0
          ? `Prayer Points: ${s.prayerPoints.join(' ; ')}`
          : '',
        s.personalNotes.trim()
          ? `Personal Notes: ${s.personalNotes.trim().slice(0, 400)}`
          : '',
        !s.summary && (s.cleanedTranscript || s.rawTranscript)
          ? `Excerpt: ${(s.cleanedTranscript || s.rawTranscript).slice(0, 1200)}`
          : '',
      ].filter(Boolean);
      return lines.join('\n');
    })
    .join('\n\n');
}

export async function syncSubscriptionMetadata(sub: {
  productId?: string | null;
  expiresAt?: string | null;
  canceled?: boolean;
}): Promise<UserQuota | null> {
  const authHeaders = await getAuthHeaders();
  if (!authHeaders.Authorization) return null;

  const response = await fetch(`${API_BASE_URL}/api/account`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({ subscriptionSync: sub }),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { quota?: UserQuota | null };
  return data.quota ?? null;
}

export async function askSermons(params: {
  question: string;
  mode: 'single' | 'library';
  contextText: string;
  history: AskMessage[];
}): Promise<string> {
  const authHeaders = await getAuthHeaders();
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(params),
    });
  } catch (err) {
    const detail = err instanceof Error ? ` (${err.message})` : '';
    throw new Error(
      `Could not reach the sermon assistant${detail}. Check your internet connection and try again.`
    );
  }

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as { answer?: string };
  const answer = (data.answer || '').trim();
  if (!answer) {
    throw new Error('No response returned. Please try again.');
  }
  return answer;
}
