import React, { useEffect, useState } from 'react';
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LanguagePicker } from '../components/LanguagePicker';
import { SUPPORT_EMAIL } from '../constants/legal';
import { grantAiConsent, hasAiConsent, revokeAiConsent } from '../storage/aiConsent';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { AppSettings } from '../types/sermon';
import { INSTALLED_APP_VERSION } from '../utils/version';
import { LegalDocType } from './LegalScreen';

const DEVELOPER_WEBSITE = 'https://fajostech.com';
const WEB_APP_URL = 'https://sermon-voicenote.vercel.app';

interface SettingsScreenProps {
  settings: AppSettings;
  onSave: (next: AppSettings) => Promise<void>;
  onOpenLegal: (doc: LegalDocType) => void;
  onBack: () => void;
}

export function SettingsScreen({
  settings,
  onSave,
  onOpenLegal,
  onBack,
}: SettingsScreenProps) {
  const [draft, setDraft] = useState<AppSettings>({ ...settings });
  const [savedNotice, setSavedNotice] = useState(false);
  const [aiConsentGranted, setAiConsentGranted] = useState(false);

  useEffect(() => {
    void hasAiConsent().then(setAiConsentGranted);
  }, []);

  const handleToggleAiConsent = async (val: boolean) => {
    if (val) {
      await grantAiConsent();
    } else {
      await revokeAiConsent();
    }
    setAiConsentGranted(val);
  };

  const handleSave = async () => {
    await onSave({
      ...draft,
      defaultChurch: draft.defaultChurch.trim(),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Preferences</Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {savedNotice ? (
          <View style={styles.savedBanner}>
            <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
            <Text style={styles.savedBannerText}>Preferences saved.</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Language Preferences</Text>
          <Text style={styles.helperText}>
            Choose your default language or bilingual mix for new sermon recordings. Supports English, Yorùbá, French, Spanish, German, Portuguese, Swahili, and more.
          </Text>

          <Text style={styles.label}>Default Sermon Language</Text>
          <LanguagePicker
            value={draft.defaultLanguageProfile}
            onChange={(id) =>
              setDraft((prev) => ({ ...prev, defaultLanguageProfile: id }))
            }
          />

          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: SPACING.md }}>
              <Text style={styles.switchTitle}>
                Inline Translations for Mixed Languages
              </Text>
              <Text style={styles.helperText}>
                Keeps original phrases (with accurate accents & diacritics) and adds a short translation in parentheses when sermons switch languages.
              </Text>
            </View>
            <Switch
              value={draft.includeTranslations}
              onValueChange={(val) =>
                setDraft((prev) => ({ ...prev, includeTranslations: val }))
              }
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
              thumbColor={COLORS.white}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Church Defaults</Text>
          <Text style={styles.label}>Home Church Name</Text>
          <TextInput
            style={styles.input}
            value={draft.defaultChurch}
            onChangeText={(text) =>
              setDraft((prev) => ({ ...prev, defaultChurch: text }))
            }
            placeholder="e.g. Grace Chapel, Hillsong, Notre-Dame..."
            placeholderTextColor={COLORS.inkMuted}
          />
          <Text style={styles.helperText}>
            Automatically pre-filled whenever you start a new sermon recording.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>AI Data Processing</Text>
          <View style={[styles.switchRow, { marginTop: 4, borderTopWidth: 0, paddingTop: 0 }]}>
            <View style={{ flex: 1, paddingRight: SPACING.md }}>
              <Text style={styles.switchTitle}>
                Allow AI Transcription &amp; Study Assistant
              </Text>
              <Text style={styles.helperText}>
                Permits sending your sermon audio, transcripts, and Ask My Sermons questions securely to OpenAI for processing. Turn off anytime to revoke permission.
              </Text>
            </View>
            <Switch
              value={aiConsentGranted}
              onValueChange={handleToggleAiConsent}
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
              thumbColor={COLORS.white}
            />
          </View>
        </View>

        <View style={styles.infoCard}>
          <Ionicons name="shield-checkmark-outline" size={20} color={COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.infoTitle}>Private On-Device Notes</Text>
            <Text style={styles.helperText}>
              Your sermon notes, reflections, and recordings are stored locally on your device. No account or login is required.
            </Text>
          </View>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSave}>
          <Text style={styles.primaryBtnText}>Save Preferences</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>About & Developer</Text>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Developer</Text>
            <Text style={styles.aboutValue}>Fajostech / Femi Adeyemi</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Website</Text>
            <TouchableOpacity onPress={() => void Linking.openURL(DEVELOPER_WEBSITE)}>
              <Text style={styles.aboutLink}>fajostech.com</Text>
            </TouchableOpacity>
          </View>
          {Platform.OS !== 'ios' ? (
            <View style={styles.aboutRow}>
              <Text style={styles.aboutLabel}>Web App</Text>
              <TouchableOpacity onPress={() => void Linking.openURL(WEB_APP_URL)}>
                <Text style={styles.aboutLink}>sermon-voicenote.vercel.app</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Support</Text>
            <TouchableOpacity
              onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
            >
              <Text style={styles.aboutLink}>{SUPPORT_EMAIL}</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.aboutRow, styles.aboutRowLast]}>
            <Text style={styles.aboutLabel}>App Version</Text>
            <Text style={styles.aboutValue}>v{INSTALLED_APP_VERSION}</Text>
          </View>
        </View>

        <View style={styles.legalLinksRow}>
          <TouchableOpacity onPress={() => onOpenLegal('privacy')}>
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </TouchableOpacity>
          <Text style={styles.legalDot}>•</Text>
          <TouchableOpacity onPress={() => onOpenLegal('terms')}>
            <Text style={styles.legalLink}>Terms of Use</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
  },
  saveHeaderBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
  },
  saveHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
    paddingBottom: 48,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.successBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  savedBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.success,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: SPACING.xs,
  },
  helperText: {
    fontSize: 12,
    color: COLORS.inkMuted,
    lineHeight: 18,
    marginTop: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkSecondary,
    marginBottom: 6,
    marginTop: SPACING.sm,
  },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.ink,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    backgroundColor: COLORS.surfaceWarm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: 4,
  },
  legalLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
    textDecorationLine: 'underline',
  },
  legalDot: {
    color: COLORS.inkMuted,
  },
  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  aboutRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  aboutLabel: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    fontWeight: '600',
  },
  aboutValue: {
    fontSize: 13,
    color: COLORS.ink,
    fontWeight: '700',
  },
  aboutLink: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
