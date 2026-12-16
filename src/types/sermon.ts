/**
 * Flexible language profile ID:
 * - Single language code: "auto", "en", "fr", "es", "de", "yo", ...
 * - Bilingual / code-switched pair: "en+yo", "en+es", "fr+en", "de+en", ...
 */
export type LanguageProfileId = string;

export type TranscriptionStatus =
  | 'audio_only'
  | 'transcribing'
  | 'structuring'
  | 'ready'
  | 'error';

export interface ScriptureReference {
  reference: string;
  context: string;
  quote?: string;
}

export interface StructuredSermonOutput {
  title: string;
  summary: string;
  cleanedTranscript: string;
  keyTakeaways: string[];
  scriptures: ScriptureReference[];
  actionPoints: string[];
  prayerPoints: string[];
  detectedLanguages: string[];
}

export interface SermonNote {
  id: string;
  title: string;
  church: string;
  preacher: string;
  series: string;
  sermonDate: string; // ISO date string YYYY-MM-DD
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  languageProfile: LanguageProfileId;
  detectedLanguages: string[];
  audioUri: string | null;
  /** Ordered list of 3-minute rolling audio chunk URIs for long sermons (60-120+ min) */
  audioChunks?: string[];
  audioDurationSec: number;
  rawTranscript: string;
  cleanedTranscript: string;
  summary: string;
  keyTakeaways: string[];
  scriptures: ScriptureReference[];
  actionPoints: string[];
  prayerPoints: string[];
  personalNotes: string;
  status: TranscriptionStatus;
  errorMessage?: string;
}

export interface SermonFilter {
  query: string;
  church: string | null;
  preacher: string | null;
  series: string | null;
  language: string | null;
}

export interface OrganizationFacets {
  churches: string[];
  preachers: string[];
  seriesList: string[];
  languages: string[];
}

/**
 * User-facing preferences only — AI provider keys & models are managed on the backend.
 */
export interface AppSettings {
  defaultLanguageProfile: LanguageProfileId;
  defaultChurch: string;
  includeTranslations: boolean;
}
