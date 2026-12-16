import { AppSettings } from '../types/sermon';

const SETTINGS_KEY = 'sermon_voicenote_settings_v2';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultLanguageProfile: 'auto',
  defaultChurch: '',
  includeTranslations: true,
};

export async function loadSettings(): Promise<AppSettings> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }
}
