import * as SecureStore from 'expo-secure-store';
import { AppSettings } from '../types/sermon';

const SETTINGS_KEY = 'sermon_voicenote_settings_v2';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultLanguageProfile: 'auto',
  defaultChurch: '',
  includeTranslations: true,
};

export async function loadSettings(): Promise<AppSettings> {
  const prefsRaw = await SecureStore.getItemAsync(SETTINGS_KEY);
  if (!prefsRaw) return { ...DEFAULT_SETTINGS };
  try {
    return {
      ...DEFAULT_SETTINGS,
      ...(JSON.parse(prefsRaw) as Partial<AppSettings>),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
}
