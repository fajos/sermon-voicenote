import { LanguageProfileId } from '../types/sermon';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  isoHint?: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'auto', name: 'Auto-Detect', nativeName: 'Any Language / Mix' },
  { code: 'en', name: 'English', nativeName: 'English', isoHint: 'en' },
  { code: 'yo', name: 'Yorùbá', nativeName: 'Èdè Yorùbá', isoHint: 'yo' },
  { code: 'fr', name: 'French', nativeName: 'Français', isoHint: 'fr' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', isoHint: 'es' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', isoHint: 'de' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', isoHint: 'pt' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', isoHint: 'sw' },
  { code: 'ig', name: 'Igbo', nativeName: 'Asụsụ Igbo', isoHint: 'ig' },
  { code: 'ha', name: 'Hausa', nativeName: 'Harshen Hausa', isoHint: 'ha' },
  { code: 'pcm', name: 'Nigerian Pidgin', nativeName: 'Naijá Pidgin' },
  { code: 'tw', name: 'Twi / Akan', nativeName: 'Twi', isoHint: 'ak' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', isoHint: 'it' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', isoHint: 'nl' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', isoHint: 'pl' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', isoHint: 'ru' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', isoHint: 'ar' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', isoHint: 'zh' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', isoHint: 'ko' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', isoHint: 'hi' },
  { code: 'tl', name: 'Tagalog', nativeName: 'Filipino / Tagalog', isoHint: 'tl' },
];

export interface QuickLanguagePreset {
  id: LanguageProfileId;
  label: string;
}

export const QUICK_LANGUAGE_PRESETS: QuickLanguagePreset[] = [
  { id: 'auto', label: 'Auto-Detect' },
  { id: 'en+yo', label: 'English + Yorùbá' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'French' },
  { id: 'es', label: 'Spanish' },
  { id: 'de', label: 'German' },
  { id: 'en+fr', label: 'English + French' },
  { id: 'en+es', label: 'English + Spanish' },
  { id: 'pt', label: 'Portuguese' },
  { id: 'yo', label: 'Yorùbá' },
];

export function findLanguageByCode(code: string): LanguageOption {
  const normalized = code.trim().toLowerCase();
  return (
    SUPPORTED_LANGUAGES.find((lang) => lang.code === normalized) ??
    SUPPORTED_LANGUAGES[0]
  );
}

/**
 * Supports both new "en+yo" / "fr" IDs and legacy "en-yo" IDs.
 */
export function parseLanguageProfile(id: LanguageProfileId): {
  primary: LanguageOption;
  secondary: LanguageOption | null;
} {
  const clean = (id || 'auto').trim().toLowerCase();
  const separator = clean.includes('+') ? '+' : clean.includes('-') ? '-' : null;

  if (!separator) {
    return { primary: findLanguageByCode(clean), secondary: null };
  }

  const [first, second] = clean.split(separator);
  const primary = findLanguageByCode(first || 'auto');
  const secondary =
    second && second !== first && second !== 'auto'
      ? findLanguageByCode(second)
      : null;

  return { primary, secondary };
}

export function buildLanguageProfileId(
  primaryCode: string,
  secondaryCode: string | null
): LanguageProfileId {
  if (!primaryCode || primaryCode === 'auto') {
    return secondaryCode && secondaryCode !== 'auto'
      ? `auto+${secondaryCode}`
      : 'auto';
  }
  if (!secondaryCode || secondaryCode === 'auto' || secondaryCode === primaryCode) {
    return primaryCode;
  }
  return `${primaryCode}+${secondaryCode}`;
}

export function formatLanguageProfileLabel(id: LanguageProfileId): string {
  const { primary, secondary } = parseLanguageProfile(id);
  if (primary.code === 'auto' && !secondary) {
    return 'Auto-Detect';
  }
  if (secondary) {
    return `${primary.name} + ${secondary.name}`;
  }
  return primary.name;
}

export function describeLanguageProfile(id: LanguageProfileId): string {
  const { primary, secondary } = parseLanguageProfile(id);
  if (primary.code === 'auto' && !secondary) {
    return 'Automatically detects any spoken language or multilingual mix.';
  }
  if (secondary) {
    return `Optimized for bilingual sermons switching between ${primary.name} and ${secondary.name}.`;
  }
  return `Optimized for sermons delivered in ${primary.name} (${primary.nativeName}).`;
}
