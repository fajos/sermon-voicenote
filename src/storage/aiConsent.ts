import AsyncStorage from '@react-native-async-storage/async-storage';

const AI_CONSENT_KEY = 'sermon_voicenote_ai_consent_v1';

export interface AiConsentRecord {
  accepted: boolean;
  acceptedAt: string | null;
  version: string;
}

export async function getAiConsentRecord(): Promise<AiConsentRecord> {
  try {
    const raw = await AsyncStorage.getItem(AI_CONSENT_KEY);
    if (!raw) {
      return { accepted: false, acceptedAt: null, version: '1.0' };
    }
    const parsed = JSON.parse(raw) as Partial<AiConsentRecord>;
    return {
      accepted: Boolean(parsed.accepted),
      acceptedAt: typeof parsed.acceptedAt === 'string' ? parsed.acceptedAt : null,
      version: typeof parsed.version === 'string' ? parsed.version : '1.0',
    };
  } catch {
    return { accepted: false, acceptedAt: null, version: '1.0' };
  }
}

export async function hasAiConsent(): Promise<boolean> {
  const record = await getAiConsentRecord();
  return record.accepted;
}

export async function grantAiConsent(): Promise<void> {
  const record: AiConsentRecord = {
    accepted: true,
    acceptedAt: new Date().toISOString(),
    version: '1.0',
  };
  await AsyncStorage.setItem(AI_CONSENT_KEY, JSON.stringify(record));
}

export async function revokeAiConsent(): Promise<void> {
  await AsyncStorage.removeItem(AI_CONSENT_KEY);
}
