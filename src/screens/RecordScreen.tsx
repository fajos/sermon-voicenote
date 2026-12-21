import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AiConsentModal } from '../components/AiConsentModal';
import { AudioPlayerBar } from '../components/AudioPlayerBar';
import { LanguagePicker } from '../components/LanguagePicker';
import { useSermonRecorder } from '../hooks/useSermonRecorder';
import {
  UserQuota,
  structureSermonTranscript,
  transcribeSermonChunks,
} from '../services/api';
import { pickAndPrepareAudioFile } from '../services/audioImport';
import { grantAiConsent, hasAiConsent } from '../storage/aiConsent';
import { createId, saveSermon } from '../storage/database';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import {
  AppSettings,
  LanguageProfileId,
  SermonNote,
} from '../types/sermon';
import { formatDuration } from '../utils/format';

interface RecordScreenProps {
  settings: AppSettings;
  onCreated: (sermon: SermonNote) => void;
  onQuotaUpdate?: (quota: UserQuota) => void;
  onBack: () => void;
}

type CaptureMode = 'voice' | 'import' | 'paste';

export function RecordScreen({
  settings,
  onCreated,
  onQuotaUpdate,
  onBack,
}: RecordScreenProps) {
  const recorder = useSermonRecorder();

  const [mode, setMode] = useState<CaptureMode>('voice');
  const [languageProfile, setLanguageProfile] = useState<LanguageProfileId>(
    settings.defaultLanguageProfile
  );
  const [title, setTitle] = useState('');
  const [church, setChurch] = useState(settings.defaultChurch);
  const [preacher, setPreacher] = useState('');
  const [series, setSeries] = useState('');
  const [pastedTranscript, setPastedTranscript] = useState('');

  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedChunks, setRecordedChunks] = useState<string[]>([]);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [importedFileSize, setImportedFileSize] = useState(0);
  const [importingStatus, setImportingStatus] = useState<string | null>(null);

  const [processingStage, setProcessingStage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingConsentAction, setPendingConsentAction] = useState<
    'transcribe' | 'structure' | null
  >(null);

  const handleStopRecording = async () => {
    setErrorMsg(null);
    const result = await recorder.stopRecording();
    if (result) {
      setRecordedUri(result.uri);
      setRecordedChunks(result.chunks);
      setRecordedDuration(result.durationSec);
      setImportedFileName(null);
      setImportedFileSize(0);
    }
  };

  const handleDiscardAudio = () => {
    setRecordedUri(null);
    setRecordedChunks([]);
    setRecordedDuration(0);
    setImportedFileName(null);
    setImportedFileSize(0);
    setErrorMsg(null);
  };

  const handlePickAudioFile = async () => {
    setErrorMsg(null);
    try {
      setImportingStatus('Opening file picker...');
      const result = await pickAndPrepareAudioFile((status) =>
        setImportingStatus(status)
      );
      setImportingStatus(null);
      if (!result) return;

      setRecordedUri(result.uri);
      setRecordedChunks(result.chunks);
      setRecordedDuration(result.durationSec);
      setImportedFileName(result.name);
      setImportedFileSize(result.sizeBytes);
    } catch (err) {
      setImportingStatus(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to import audio file.'
      );
    }
  };

  const buildBaseSermon = (overrides: Partial<SermonNote>): SermonNote => {
    const now = new Date().toISOString();
    return {
      id: createId('sermon'),
      title: title.trim() || `Sermon Note (${now.slice(0, 10)})`,
      church: church.trim(),
      preacher: preacher.trim(),
      series: series.trim(),
      sermonDate: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
      languageProfile,
      detectedLanguages: [],
      audioUri: recordedUri,
      audioChunks: recordedChunks,
      audioDurationSec: recordedDuration,
      rawTranscript: '',
      cleanedTranscript: '',
      summary: '',
      keyTakeaways: [],
      scriptures: [],
      actionPoints: [],
      prayerPoints: [],
      personalNotes: '',
      status: 'audio_only',
      ...overrides,
    };
  };

  const handleSaveAudioOnly = async () => {
    if (!recordedUri) return;
    setErrorMsg(null);
    const sermon = await saveSermon(
      buildBaseSermon({
        status: 'audio_only',
      })
    );
    onCreated(sermon);
  };

  const handleTranscribeAndStructure = async () => {
    const chunksToProcess =
      recordedChunks.length > 0
        ? recordedChunks
        : recordedUri
        ? [recordedUri]
        : [];
    if (chunksToProcess.length === 0) return;
    if (!(await hasAiConsent())) {
      setPendingConsentAction('transcribe');
      return;
    }
    setErrorMsg(null);

    try {
      setProcessingStage(
        chunksToProcess.length > 1
          ? `Transcribing part 1 of ${chunksToProcess.length}...`
          : 'Transcribing sermon audio...'
      );
      const rawTranscript = await transcribeSermonChunks({
        audioUris: chunksToProcess,
        languageProfile,
        onProgress: (current, total) => {
          if (total > 1) {
            setProcessingStage(`Transcribing part ${current} of ${total}...`);
          }
        },
        onQuotaUpdate,
      });

      setProcessingStage('Organizing notes & Bible references...');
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

      const sermon = await saveSermon(
        buildBaseSermon({
          title: title.trim() || structured.title,
          rawTranscript,
          cleanedTranscript: structured.cleanedTranscript,
          summary: structured.summary,
          keyTakeaways: structured.keyTakeaways,
          scriptures: structured.scriptures,
          actionPoints: structured.actionPoints,
          prayerPoints: structured.prayerPoints,
          detectedLanguages: structured.detectedLanguages,
          status: 'ready',
        })
      );

      setProcessingStage(null);
      onCreated(sermon);
    } catch (err) {
      setProcessingStage(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to transcribe and organize sermon.'
      );
    }
  };

  const handleStructurePastedText = async () => {
    const raw = pastedTranscript.trim();
    if (!raw) {
      setErrorMsg('Paste or type a sermon transcript first.');
      return;
    }
    if (!(await hasAiConsent())) {
      setPendingConsentAction('structure');
      return;
    }
    setErrorMsg(null);

    try {
      setProcessingStage('Organizing notes & Bible references...');
      const structured = await structureSermonTranscript({
        rawTranscript: raw,
        languageProfile,
        metadata: {
          title: title.trim() || undefined,
          church: church.trim() || undefined,
          preacher: preacher.trim() || undefined,
          series: series.trim() || undefined,
        },
        settings,
      });

      const saved = await saveSermon(
        buildBaseSermon({
          audioUri: null,
          audioChunks: [],
          audioDurationSec: 0,
          title: title.trim() || structured.title,
          rawTranscript: raw,
          cleanedTranscript: structured.cleanedTranscript,
          summary: structured.summary,
          keyTakeaways: structured.keyTakeaways,
          scriptures: structured.scriptures,
          actionPoints: structured.actionPoints,
          prayerPoints: structured.prayerPoints,
          detectedLanguages: structured.detectedLanguages,
          status: 'ready',
        })
      );
      setProcessingStage(null);
      onCreated(saved);
    } catch (err) {
      setProcessingStage(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to organize sermon notes.'
      );
    }
  };

  const handleSaveRawTranscript = async () => {
    const raw = pastedTranscript.trim();
    if (!raw) {
      setErrorMsg('Paste or type a sermon transcript first.');
      return;
    }
    const saved = await saveSermon(
      buildBaseSermon({
        audioUri: null,
        audioChunks: [],
        audioDurationSec: 0,
        rawTranscript: raw,
        cleanedTranscript: raw,
        status: 'ready',
      })
    );
    onCreated(saved);
  };

  const isBusy = Boolean(processingStage) || Boolean(importingStatus);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          disabled={isBusy}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New Sermon Note</Text>
        <View style={{ width: 30 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.modeTabs}>
          <TouchableOpacity
            style={[styles.modeTab, mode === 'voice' && styles.modeTabActive]}
            onPress={() => setMode('voice')}
            disabled={recorder.isRecording || isBusy}
          >
            <Ionicons
              name="mic-outline"
              size={15}
              color={mode === 'voice' ? COLORS.white : COLORS.inkSecondary}
            />
            <Text style={[styles.modeTabText, mode === 'voice' && styles.modeTabTextActive]}>
              Record
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeTab, mode === 'import' && styles.modeTabActive]}
            onPress={() => setMode('import')}
            disabled={recorder.isRecording || isBusy}
          >
            <Ionicons
              name="cloud-upload-outline"
              size={15}
              color={mode === 'import' ? COLORS.white : COLORS.inkSecondary}
            />
            <Text style={[styles.modeTabText, mode === 'import' && styles.modeTabTextActive]}>
              Import Audio
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeTab, mode === 'paste' && styles.modeTabActive]}
            onPress={() => setMode('paste')}
            disabled={recorder.isRecording || isBusy}
          >
            <Ionicons
              name="document-text-outline"
              size={15}
              color={mode === 'paste' ? COLORS.white : COLORS.inkSecondary}
            />
            <Text style={[styles.modeTabText, mode === 'paste' && styles.modeTabTextActive]}>
              Paste Text
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Spoken Language</Text>
          <LanguagePicker value={languageProfile} onChange={setLanguageProfile} />
        </View>

        {mode === 'voice' ? (
          <View style={styles.recorderCard}>
            {!recordedUri ? (
              <>
                <Text style={styles.timer}>{formatDuration(recorder.elapsedSec)}</Text>
                <Text style={styles.recorderStatus}>
                  {recorder.isActivelyCapturing
                    ? recorder.completedChunkCount > 0
                      ? `Recording sermon (${recorder.completedChunkCount} segment${
                          recorder.completedChunkCount === 1 ? '' : 's'
                        } auto-saved)...`
                      : 'Listening & recording sermon...'
                    : recorder.isPaused
                    ? 'Recording paused'
                    : 'Tap the microphone to start recording (supports 60+ min sermons)'}
                </Text>

                <View style={styles.recordControls}>
                  {!recorder.isRecording ? (
                    <TouchableOpacity
                      style={styles.recordBtn}
                      onPress={recorder.startRecording}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="mic" size={34} color={COLORS.white} />
                    </TouchableOpacity>
                  ) : (
                    <>
                      <TouchableOpacity
                        style={styles.secondaryCircleBtn}
                        onPress={
                          recorder.isPaused
                            ? recorder.resumeRecording
                            : recorder.pauseRecording
                        }
                      >
                        <Ionicons
                          name={recorder.isPaused ? 'play' : 'pause'}
                          size={24}
                          color={COLORS.ink}
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.recordBtn, styles.stopBtn]}
                        onPress={handleStopRecording}
                      >
                        <Ionicons name="stop" size={30} color={COLORS.white} />
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </>
            ) : (
              <View style={styles.recordedPreview}>
                <View style={styles.previewHeader}>
                  <View style={styles.previewBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={COLORS.success} />
                    <Text style={styles.previewBadgeText}>
                      Audio Ready ({formatDuration(recordedDuration)}
                      {recordedChunks.length > 1
                        ? ` · ${recordedChunks.length} parts`
                        : ''}
                      )
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={handleDiscardAudio}
                    disabled={isBusy}
                  >
                    <Text style={styles.discardText}>Re-record</Text>
                  </TouchableOpacity>
                </View>

                <AudioPlayerBar
                  uri={recordedUri}
                  fallbackDurationSec={recordedDuration}
                />

                <TouchableOpacity
                  style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
                  onPress={handleTranscribeAndStructure}
                  disabled={isBusy}
                >
                  {processingStage ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Ionicons name="sparkles" size={18} color={COLORS.white} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {processingStage || 'Transcribe & Structure Notes'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={handleSaveAudioOnly}
                  disabled={isBusy}
                >
                  <Ionicons name="cloud-offline-outline" size={17} color={COLORS.ink} />
                  <Text style={styles.outlineBtnText}>Save Audio Only (Transcribe Later)</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : mode === 'import' ? (
          <View style={styles.recorderCard}>
            {!recordedUri ? (
              <View style={styles.importDropZone}>
                <View style={styles.importIconWrap}>
                  {importingStatus ? (
                    <ActivityIndicator size="large" color={COLORS.primary} />
                  ) : (
                    <Ionicons
                      name="musical-notes-outline"
                      size={32}
                      color={COLORS.primary}
                    />
                  )}
                </View>
                <Text style={styles.importTitle}>
                  {importingStatus || 'Import Recorded Sermon Audio'}
                </Text>
                <Text style={styles.importSubtitle}>
                  Supports MP3, M4A, WAV, OGG, WebM, and voice memos. Long sermons are automatically split into uploadable segments.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
                  onPress={handlePickAudioFile}
                  disabled={isBusy}
                >
                  <Ionicons name="folder-open-outline" size={18} color={COLORS.white} />
                  <Text style={styles.primaryBtnText}>Choose Audio File</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.recordedPreview}>
                <View style={styles.previewHeader}>
                  <View style={[styles.previewBadge, { flex: 1, marginRight: SPACING.sm }]}>
                    <Ionicons name="checkmark-circle" size={16} color={COLORS.success} />
                    <Text style={styles.previewBadgeText} numberOfLines={1}>
                      {importedFileName || 'Audio File Ready'}
                      {importedFileSize > 0
                        ? ` (${(importedFileSize / (1024 * 1024)).toFixed(1)} MB`
                        : ''}
                      {recordedChunks.length > 1
                        ? ` · ${recordedChunks.length} parts)`
                        : importedFileSize > 0
                        ? ')'
                        : ''}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={handleDiscardAudio}
                    disabled={isBusy}
                  >
                    <Text style={styles.discardText}>Change</Text>
                  </TouchableOpacity>
                </View>

                <AudioPlayerBar
                  uri={recordedUri}
                  fallbackDurationSec={recordedDuration}
                />

                <TouchableOpacity
                  style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
                  onPress={handleTranscribeAndStructure}
                  disabled={isBusy}
                >
                  {processingStage ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Ionicons name="sparkles" size={18} color={COLORS.white} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {processingStage || 'Transcribe & Structure Notes'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={handleSaveAudioOnly}
                  disabled={isBusy}
                >
                  <Ionicons name="cloud-offline-outline" size={17} color={COLORS.ink} />
                  <Text style={styles.outlineBtnText}>Save Audio Only (Transcribe Later)</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Paste or Type Sermon Transcript</Text>
            <TextInput
              style={styles.textArea}
              multiline
              textAlignVertical="top"
              value={pastedTranscript}
              onChangeText={setPastedTranscript}
              placeholder="Paste sermon text in any language or mix (English, Yorùbá, French, Spanish, German...)..."
              placeholderTextColor={COLORS.inkMuted}
            />
            <TouchableOpacity
              style={[
                styles.primaryBtn,
                { marginTop: SPACING.md },
                isBusy && styles.btnDisabled,
              ]}
              onPress={handleStructurePastedText}
              disabled={isBusy}
            >
              {processingStage ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Ionicons name="sparkles" size={18} color={COLORS.white} />
              )}
              <Text style={styles.primaryBtnText}>
                {processingStage || 'Generate Structured Notes'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={handleSaveRawTranscript}
              disabled={isBusy}
            >
              <Text style={styles.outlineBtnText}>Save Transcript Without Structuring</Text>
            </TouchableOpacity>
          </View>
        )}

        {recorder.error || errorMsg ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={COLORS.danger} />
            <Text style={styles.errorText}>{errorMsg || recorder.error}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Sermon Details (Optional)</Text>
          <Text style={styles.hint}>
            Leave the title blank to generate one automatically from the message.
          </Text>

          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Sermon Title (optional)"
            placeholderTextColor={COLORS.inkMuted}
          />
          <View style={styles.twoCol}>
            <TextInput
              style={[styles.input, styles.halfInput]}
              value={preacher}
              onChangeText={setPreacher}
              placeholder="Preacher"
              placeholderTextColor={COLORS.inkMuted}
            />
            <TextInput
              style={[styles.input, styles.halfInput]}
              value={church}
              onChangeText={setChurch}
              placeholder="Church"
              placeholderTextColor={COLORS.inkMuted}
            />
          </View>
          <TextInput
            style={styles.input}
            value={series}
            onChangeText={setSeries}
            placeholder="Series (e.g. Kingdom Living)"
            placeholderTextColor={COLORS.inkMuted}
          />
        </View>
      </ScrollView>

      <AiConsentModal
        visible={Boolean(pendingConsentAction)}
        onAccept={async () => {
          const action = pendingConsentAction;
          setPendingConsentAction(null);
          await grantAiConsent();
          if (action === 'transcribe') {
            void handleTranscribeAndStructure();
          } else if (action === 'structure') {
            void handleStructurePastedText();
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
  backBtn: { padding: 4 },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 48,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
  },
  modeTabActive: {
    backgroundColor: COLORS.primary,
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  modeTabTextActive: {
    color: COLORS.white,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  hint: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginBottom: 4,
  },
  recorderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  timer: {
    fontSize: 44,
    fontWeight: '700',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  recorderStatus: {
    fontSize: 13,
    color: COLORS.inkMuted,
    marginTop: 4,
    marginBottom: SPACING.xl,
    textAlign: 'center',
  },
  recordControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xl,
  },
  recordBtn: {
    width: 78,
    height: 78,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.recording,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.recording,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  stopBtn: {
    backgroundColor: COLORS.ink,
  },
  secondaryCircleBtn: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordedPreview: {
    width: '100%',
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  previewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.success,
    flexShrink: 1,
  },
  discardText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
  importDropZone: {
    width: '100%',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.sm,
  },
  importIconWrap: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  importTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  importSubtitle: {
    fontSize: 12,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: SPACING.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: SPACING.lg,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  outlineBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  textArea: {
    minHeight: 150,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    fontSize: 14,
    color: COLORS.ink,
    lineHeight: 21,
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
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  halfInput: {
    flex: 1,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.dangerBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.danger,
  },
});
