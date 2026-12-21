import { Platform } from 'react-native';
import { parseLanguageProfile } from '../constants/languages';
import {
  AppSettings,
  LanguageProfileId,
  StructuredSermonOutput,
} from '../types/sermon';
import { appendAudioToFormData } from './audioUpload';
import { getCurrentIdToken } from './firebase';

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
  return token ? { Authorization: `Bearer ${token}` } : {};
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
