import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AiConsentModal } from '../components/AiConsentModal';
import { AskSermonsModal } from '../components/AskSermonsModal';
import { AudioPlayerBar } from '../components/AudioPlayerBar';
import { BibleVerseModal } from '../components/BibleVerseModal';
import { ExportModal } from '../components/ExportModal';
import { LanguagePicker } from '../components/LanguagePicker';
import { QuoteCardModal } from '../components/QuoteCardModal';
import { formatLanguageProfileLabel } from '../constants/languages';
import {
  structureSermonTranscript,
  transcribeSermonChunks,
} from '../services/api';
import { grantAiConsent, hasAiConsent } from '../storage/aiConsent';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { AppSettings, ScriptureReference, SermonNote } from '../types/sermon';
import { formatDisplayDate } from '../utils/format';

interface SermonDetailScreenProps {
  sermon: SermonNote;
  settings: AppSettings;
  onUpdate: (updated: SermonNote) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onBack: () => void;
}

type DetailTab = 'notes' | 'transcript' | 'reflections';

export function SermonDetailScreen({
  sermon,
  settings,
  onUpdate,
  onDelete,
  onBack,
}: SermonDetailScreenProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('notes');
  const [editingMeta, setEditingMeta] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [pendingConsentAction, setPendingConsentAction] = useState<
    'transcribe' | 'restructure' | null
  >(null);
  const [activeScripture, setActiveScripture] =
    useState<ScriptureReference | null>(null);
  const [quoteCardState, setQuoteCardState] = useState<{
    visible: boolean;
    quote?: string;
    sublabel?: string;
  }>({ visible: false });

  const [title, setTitle] = useState(sermon.title);
  const [church, setChurch] = useState(sermon.church);
  const [preacher, setPreacher] = useState(sermon.preacher);
  const [series, setSeries] = useState(sermon.series);
  const [languageProfile, setLanguageProfile] = useState(sermon.languageProfile);

  const [transcriptDraft, setTranscriptDraft] = useState(
    sermon.cleanedTranscript || sermon.rawTranscript
  );
  const [personalNotesDraft, setPersonalNotesDraft] = useState(sermon.personalNotes);

  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const flashBanner = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(null), 2400);
  };

  const handleSaveMeta = async () => {
    await onUpdate({
      ...sermon,
      title: title.trim() || sermon.title,
      church: church.trim(),
      preacher: preacher.trim(),
      series: series.trim(),
      languageProfile,
    });
    setEditingMeta(false);
    flashBanner('Sermon details updated.');
  };

  const handleSaveTranscript = async () => {
    await onUpdate({
      ...sermon,
      cleanedTranscript: transcriptDraft,
      rawTranscript: sermon.rawTranscript || transcriptDraft,
    });
    flashBanner('Transcript saved.');
  };

  const handleSaveReflections = async () => {
    await onUpdate({
      ...sermon,
      personalNotes: personalNotesDraft,
    });
    flashBanner('Personal reflections saved.');
  };

  const handleTranscribeFromAudio = async () => {
    const chunks =
      sermon.audioChunks && sermon.audioChunks.length > 0
        ? sermon.audioChunks
        : sermon.audioUri
        ? [sermon.audioUri]
        : [];
    if (chunks.length === 0) return;
    if (!(await hasAiConsent())) {
      setPendingConsentAction('transcribe');
      return;
    }
    setErrorMsg(null);
    try {
      setBusyStage(
        chunks.length > 1
          ? `Transcribing part 1 of ${chunks.length}...`
          : 'Transcribing sermon audio...'
      );
      const rawTranscript = await transcribeSermonChunks({
        audioUris: chunks,
        languageProfile,
        onProgress: (current, total) => {
          if (total > 1) {
            setBusyStage(`Transcribing part ${current} of ${total}...`);
          }
        },
      });

      setBusyStage('Organizing notes & Bible references...');
      const structured = await structureSermonTranscript({
        rawTranscript,
        languageProfile,
        metadata: {
          title: title.trim() || undefined,
          church: church.trim() || undefined,
          preacher: preacher.trim() || undefined,
          series: series.trim() || undefined,
        },
        settings,
      });

      const updated: SermonNote = {
        ...sermon,
        title:
          sermon.title.startsWith('Sermon Note (') && structured.title
            ? structured.title
            : title.trim() || structured.title,
        church: church.trim(),
        preacher: preacher.trim(),
        series: series.trim(),
        languageProfile,
        rawTranscript,
        cleanedTranscript: structured.cleanedTranscript,
        summary: structured.summary,
        keyTakeaways: structured.keyTakeaways,
        scriptures: structured.scriptures,
        actionPoints: structured.actionPoints,
        prayerPoints: structured.prayerPoints,
        detectedLanguages: structured.detectedLanguages,
        status: 'ready',
        errorMessage: undefined,
      };
      setTitle(updated.title);
      setTranscriptDraft(updated.cleanedTranscript);
      await onUpdate(updated);
      setBusyStage(null);
      flashBanner('Sermon transcribed & organized!');
    } catch (err) {
      setBusyStage(null);
      setErrorMsg(err instanceof Error ? err.message : 'Transcription failed.');
    }
  };

  const handleRestructureTranscript = async () => {
    const source = transcriptDraft.trim() || sermon.rawTranscript.trim();
    if (!source) {
      setErrorMsg('There is no transcript text to organize yet.');
      return;
    }
    if (!(await hasAiConsent())) {
      setPendingConsentAction('restructure');
      return;
    }
    setErrorMsg(null);
    try {
      setBusyStage('Organizing sermon notes...');
      const structured = await structureSermonTranscript({
        rawTranscript: source,
        languageProfile,
        metadata: {
          title: title.trim() || undefined,
          church: church.trim() || undefined,
          preacher: preacher.trim() || undefined,
          series: series.trim() || undefined,
        },
        settings,
      });

      const updated: SermonNote = {
        ...sermon,
        title: title.trim() || structured.title,
        languageProfile,
        cleanedTranscript: structured.cleanedTranscript,
        summary: structured.summary,
        keyTakeaways: structured.keyTakeaways,
        scriptures: structured.scriptures,
        actionPoints: structured.actionPoints,
        prayerPoints: structured.prayerPoints,
        detectedLanguages: structured.detectedLanguages,
        status: 'ready',
        errorMessage: undefined,
      };
      setTitle(updated.title);
      setTranscriptDraft(updated.cleanedTranscript);
      await onUpdate(updated);
      setBusyStage(null);
      setActiveTab('notes');
      flashBanner('Sermon notes refreshed.');
    } catch (err) {
      setBusyStage(null);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to organize notes.');
    }
  };

  const confirmDelete = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete "${sermon.title}"?`)) {
        void onDelete(sermon.id);
      }
      return;
    }
    Alert.alert('Delete Sermon Note', `Remove "${sermon.title}" from this device?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void onDelete(sermon.id);
        },
      },
    ]);
  };

  const langLabel =
    sermon.detectedLanguages.length > 0
      ? sermon.detectedLanguages.join(' + ')
      : formatLanguageProfileLabel(sermon.languageProfile);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.iconAction}>
          <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
        </TouchableOpacity>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setAskOpen(true)}
            style={styles.askBtn}
            accessibilityLabel="Ask questions about this sermon"
          >
            <Ionicons name="chatbubbles-outline" size={16} color={COLORS.primary} />
            <Text style={styles.askBtnText}>Ask</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setQuoteCardState({ visible: true })}
            style={styles.iconAction}
            accessibilityLabel="Create shareable quote card"
          >
            <Ionicons name="image-outline" size={21} color={COLORS.ink} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setEditingMeta((v) => !v)}
            style={styles.iconAction}
            accessibilityLabel="Edit sermon details"
          >
            <Ionicons
              name={editingMeta ? 'close-outline' : 'create-outline'}
              size={21}
              color={COLORS.ink}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setExportOpen(true)}
            style={styles.shareBtn}
            accessibilityLabel="Share and export sermon note"
          >
            <Ionicons name="share-outline" size={17} color={COLORS.white} />
            <Text style={styles.shareBtnText}>Export</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={confirmDelete}
            style={styles.iconAction}
            accessibilityLabel="Delete sermon note"
          >
            <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {bannerMsg ? (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle" size={17} color={COLORS.success} />
            <Text style={styles.successBannerText}>{bannerMsg}</Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={17} color={COLORS.danger} />
            <Text style={styles.errorBannerText}>{errorMsg}</Text>
          </View>
        ) : null}

        {editingMeta ? (
          <View style={styles.editCard}>
            <Text style={styles.editHeading}>Edit Sermon Details</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Sermon Title"
              placeholderTextColor={COLORS.inkMuted}
            />
            <TextInput
              style={styles.input}
              value={preacher}
              onChangeText={setPreacher}
              placeholder="Preacher"
              placeholderTextColor={COLORS.inkMuted}
            />
            <TextInput
              style={styles.input}
              value={church}
              onChangeText={setChurch}
              placeholder="Church"
              placeholderTextColor={COLORS.inkMuted}
            />
            <TextInput
              style={styles.input}
              value={series}
              onChangeText={setSeries}
              placeholder="Series"
              placeholderTextColor={COLORS.inkMuted}
            />
            <LanguagePicker value={languageProfile} onChange={setLanguageProfile} />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveMeta}>
              <Text style={styles.primaryBtnText}>Save Details</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.titleBlock}>
            <View style={styles.badgesRow}>
              <View style={styles.langPill}>
                <Ionicons name="language-outline" size={12} color={COLORS.badgeLangText} />
                <Text style={styles.langPillText}>{langLabel}</Text>
              </View>
              <Text style={styles.dateText}>{formatDisplayDate(sermon.sermonDate)}</Text>
            </View>
            <Text style={styles.sermonTitle}>{sermon.title}</Text>
            <Text style={styles.metaLine}>
              {[sermon.preacher, sermon.church, sermon.series ? `Series: ${sermon.series}` : '']
                .filter(Boolean)
                .join('  •  ') || 'Tap edit icon to add church, preacher, or series'}
            </Text>
          </View>
        )}

        {sermon.audioUri ? (
          <AudioPlayerBar
            uri={sermon.audioUri}
            fallbackDurationSec={sermon.audioDurationSec}
          />
        ) : null}

        {sermon.status === 'audio_only' && sermon.audioUri ? (
          <View style={styles.pendingCard}>
            <Text style={styles.pendingTitle}>Audio saved offline</Text>
            <Text style={styles.pendingDesc}>
              Ready to transcribe your recording and organize key takeaways, scriptures, and prayer points.
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleTranscribeFromAudio}
              disabled={Boolean(busyStage)}
            >
              {busyStage ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Ionicons name="sparkles" size={17} color={COLORS.white} />
              )}
              <Text style={styles.primaryBtnText}>
                {busyStage || 'Transcribe & Structure Now'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.tabs}>
          {(
            [
              { id: 'notes', label: 'Structured Notes' },
              { id: 'transcript', label: 'Transcript' },
              { id: 'reflections', label: 'My Notes' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.tab, active && styles.tabActive]}
                onPress={() => setActiveTab(tab.id)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {activeTab === 'notes' ? (
          <View style={styles.sectionStack}>
            {sermon.summary ? (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Summary</Text>
                <Text style={styles.bodyText}>{sermon.summary}</Text>
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  No structured summary yet. Open the Transcript tab to organize this note.
                </Text>
              </View>
            )}

            {sermon.keyTakeaways.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Key Takeaways</Text>
                {sermon.keyTakeaways.map((item, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <View style={styles.bulletDot} />
                    <Text style={styles.bulletText}>{item}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {sermon.scriptures.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>
                  Scripture References ({sermon.scriptures.length})
                </Text>
                <View style={{ gap: SPACING.sm }}>
                  {sermon.scriptures.map((sc, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={styles.scriptureCard}
                      onPress={() => setActiveScripture(sc)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.scriptureTopRow}>
                        <Text style={styles.scriptureRef}>{sc.reference}</Text>
                        <View style={styles.readVersePill}>
                          <Ionicons name="book-outline" size={11} color="#78350F" />
                          <Text style={styles.readVerseText}>Read</Text>
                        </View>
                      </View>
                      {sc.context ? (
                        <Text style={styles.scriptureCtx}>{sc.context}</Text>
                      ) : null}
                      {sc.quote ? (
                        <Text style={styles.scriptureQuote}>“{sc.quote}”</Text>
                      ) : null}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            {sermon.actionPoints.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Action Points</Text>
                {sermon.actionPoints.map((item, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Ionicons
                      name="checkbox-outline"
                      size={16}
                      color={COLORS.primary}
                      style={{ marginTop: 2 }}
                    />
                    <Text style={styles.bulletText}>{item}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {sermon.prayerPoints.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Prayer Points</Text>
                {sermon.prayerPoints.map((item, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Ionicons
                      name="heart-outline"
                      size={16}
                      color={COLORS.gold}
                      style={{ marginTop: 2 }}
                    />
                    <Text style={styles.bulletText}>{item}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {activeTab === 'transcript' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Multilingual Transcript</Text>
            <TextInput
              style={styles.textArea}
              multiline
              textAlignVertical="top"
              value={transcriptDraft}
              onChangeText={setTranscriptDraft}
              placeholder="Transcript will appear here..."
              placeholderTextColor={COLORS.inkMuted}
            />
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.outlineBtn} onPress={handleSaveTranscript}>
                <Text style={styles.outlineBtnText}>Save Edits</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={handleRestructureTranscript}
                disabled={Boolean(busyStage)}
              >
                {busyStage ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Ionicons name="sparkles" size={16} color={COLORS.white} />
                )}
                <Text style={styles.primaryBtnText}>
                  {busyStage || 'Refresh Structured Notes'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {activeTab === 'reflections' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Personal Reflections & Study Notes</Text>
            <TextInput
              style={styles.textArea}
              multiline
              textAlignVertical="top"
              value={personalNotesDraft}
              onChangeText={setPersonalNotesDraft}
              placeholder="Write what stood out to you, personal prayers, or follow-up verses..."
              placeholderTextColor={COLORS.inkMuted}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveReflections}>
              <Text style={styles.primaryBtnText}>Save Reflections</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>

      <ExportModal
        visible={exportOpen}
        sermon={sermon}
        onOpenQuoteCard={() => setQuoteCardState({ visible: true })}
        onClose={() => setExportOpen(false)}
      />

      <BibleVerseModal
        scripture={activeScripture}
        onClose={() => setActiveScripture(null)}
        onCreateQuoteCard={(text, sublabel) =>
          setQuoteCardState({ visible: true, quote: text, sublabel })
        }
      />

      <QuoteCardModal
        visible={quoteCardState.visible}
        sermon={sermon}
        initialQuote={quoteCardState.quote}
        initialSublabel={quoteCardState.sublabel}
        onClose={() => setQuoteCardState({ visible: false })}
      />

      <AskSermonsModal
        visible={askOpen}
        mode="single"
        sermon={sermon}
        onClose={() => setAskOpen(false)}
        onCreateQuoteCard={(text, sublabel) =>
          setQuoteCardState({ visible: true, quote: text, sublabel })
        }
      />

      <AiConsentModal
        visible={Boolean(pendingConsentAction)}
        onAccept={async () => {
          const action = pendingConsentAction;
          setPendingConsentAction(null);
          await grantAiConsent();
          if (action === 'transcribe') {
            void handleTranscribeFromAudio();
          } else if (action === 'restructure') {
            void handleRestructureTranscript();
          }
        }}
        onDecline={() => setPendingConsentAction(null)}
      />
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconAction: {
    padding: 6,
  },
  askBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: '#E5D5CA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  askBtnText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  shareBtnText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: 52,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.successBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },
  successBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.success,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.dangerBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.danger,
  },
  titleBlock: {
    marginBottom: SPACING.lg,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.badgeLangBg,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  langPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.badgeLangText,
  },
  dateText: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  sermonTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.ink,
    lineHeight: 30,
  },
  metaLine: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    marginTop: 6,
  },
  editCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  editHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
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
  pendingCard: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: '#F7C9B6',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  pendingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  pendingDesc: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: 4,
    marginBottom: SPACING.md,
    gap: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: COLORS.surface,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  tabTextActive: {
    color: COLORS.ink,
  },
  sectionStack: {
    gap: SPACING.md,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  emptyCard: {
    backgroundColor: COLORS.surfaceWarm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  bodyText: {
    fontSize: 15,
    color: COLORS.ink,
    lineHeight: 23,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
    marginTop: 8,
  },
  bulletText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.ink,
    lineHeight: 21,
  },
  scriptureCard: {
    backgroundColor: COLORS.goldBg,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.gold,
    borderRadius: RADIUS.sm,
    padding: SPACING.md,
    gap: 4,
  },
  scriptureRef: {
    fontSize: 14,
    fontWeight: '800',
    color: '#78350F',
    flex: 1,
  },
  scriptureTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  readVersePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(180, 83, 9, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  readVerseText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78350F',
  },
  scriptureCtx: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  scriptureQuote: {
    fontSize: 13,
    fontStyle: 'italic',
    color: COLORS.ink,
    marginTop: 2,
  },
  textArea: {
    minHeight: 220,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    fontSize: 14,
    color: COLORS.ink,
    lineHeight: 22,
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  outlineBtn: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
});
