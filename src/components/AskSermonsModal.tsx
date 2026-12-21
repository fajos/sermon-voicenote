import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { AiConsentModal } from './AiConsentModal';
import {
  AskMessage,
  askSermons,
  buildLibraryContext,
  buildSingleSermonContext,
} from '../services/api';
import { grantAiConsent, hasAiConsent } from '../storage/aiConsent';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { SermonNote } from '../types/sermon';

interface AskSermonsModalProps {
  visible: boolean;
  mode: 'single' | 'library';
  sermon?: SermonNote;
  sermons?: SermonNote[];
  onClose: () => void;
  onCreateQuoteCard?: (text: string, sublabel?: string) => void;
}

const SINGLE_SUGGESTIONS = [
  'Summarize this sermon in 3 clear sentences',
  'Create 5 small-group discussion questions',
  'Translate any non-English phrases in this message',
  'What practical steps should I take this week?',
];

const LIBRARY_SUGGESTIONS = [
  'What main themes keep appearing in my sermons?',
  'List the key Bible verses from my recent sermons',
  'Create a 5-day reflection guide from my notes',
  'Which sermon talked about faith, prayer, or peace?',
];

export function AskSermonsModal({
  visible,
  mode,
  sermon,
  sermons = [],
  onClose,
  onCreateQuoteCard,
}: AskSermonsModalProps) {
  const [messages, setMessages] = useState<AskMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [pendingConsentQuestion, setPendingConsentQuestion] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const suggestions =
    mode === 'single' ? SINGLE_SUGGESTIONS : LIBRARY_SUGGESTIONS;

  const subtitle = useMemo(() => {
    if (mode === 'single' && sermon) {
      return sermon.title;
    }
    const count = sermons.length;
    return `Searching across ${count} ${count === 1 ? 'sermon' : 'sermons'}`;
  }, [mode, sermon, sermons.length]);

  const sendQuestion = async (rawText: string, skipConsentCheck = false) => {
    const question = rawText.trim();
    if (!question || loading) return;

    if (!skipConsentCheck && !(await hasAiConsent())) {
      setPendingConsentQuestion(question);
      return;
    }

    const contextText =
      mode === 'single' && sermon
        ? buildSingleSermonContext(sermon)
        : buildLibraryContext(sermons, question);

    if (!contextText.trim()) {
      setErrorMsg('There are no sermon notes or transcripts to ask about yet.');
      return;
    }

    const nextHistory: AskMessage[] = [
      ...messages,
      { role: 'user', content: question },
    ];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg(null);
    setLoading(true);

    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 60);

    try {
      const answer = await askSermons({
        question,
        mode,
        contextText,
        history: messages,
      });
      setMessages([...nextHistory, { role: 'assistant', content: answer }]);
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 80);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to get an answer right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string, idx: number) => {
    await Clipboard.setStringAsync(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <View style={styles.headerBadgeRow}>
                <Ionicons name="chatbubbles" size={16} color={COLORS.primary} />
                <Text style={styles.title}>
                  {mode === 'single' ? 'Ask This Sermon' : 'Ask My Sermons'}
                </Text>
              </View>
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
            <View style={styles.headerActions}>
              {messages.length > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    setMessages([]);
                    setErrorMsg(null);
                  }}
                  style={styles.clearBtn}
                  accessibilityLabel="Clear conversation"
                >
                  <Ionicons
                    name="refresh-outline"
                    size={18}
                    color={COLORS.inkSecondary}
                  />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                accessibilityLabel="Close chat"
              >
                <Ionicons name="close" size={22} color={COLORS.ink} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            keyboardShouldPersistTaps="handled"
          >
            {messages.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="sparkles" size={26} color={COLORS.gold} />
                </View>
                <Text style={styles.emptyHeading}>
                  {mode === 'single'
                    ? 'Explore this message deeper'
                    : 'Chat with your sermon library'}
                </Text>
                <Text style={styles.emptyDesc}>
                  {mode === 'single'
                    ? 'Ask questions, translate non-English phrases, or generate study-group discussion points from this sermon.'
                    : 'Ask across all your saved sermons to find teachings, compare scriptures, or build a weekly reflection guide.'}
                </Text>

                <View style={styles.suggestionsWrap}>
                  {suggestions.map((prompt) => (
                    <TouchableOpacity
                      key={prompt}
                      style={styles.suggestionChip}
                      onPress={() => sendQuestion(prompt)}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name="arrow-forward-circle-outline"
                        size={16}
                        color={COLORS.primary}
                      />
                      <Text style={styles.suggestionText}>{prompt}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                return (
                  <View
                    key={idx}
                    style={[
                      styles.bubble,
                      isUser ? styles.userBubble : styles.assistantBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bubbleText,
                        isUser ? styles.userBubbleText : styles.assistantBubbleText,
                      ]}
                      selectable
                    >
                      {msg.content}
                    </Text>
                    {!isUser ? (
                      <View style={styles.bubbleActions}>
                        <TouchableOpacity
                          style={styles.bubbleActionBtn}
                          onPress={() => handleCopy(msg.content, idx)}
                        >
                          <Ionicons
                            name={
                              copiedIdx === idx
                                ? 'checkmark-outline'
                                : 'copy-outline'
                            }
                            size={13}
                            color={COLORS.inkSecondary}
                          />
                          <Text style={styles.bubbleActionText}>
                            {copiedIdx === idx ? 'Copied' : 'Copy'}
                          </Text>
                        </TouchableOpacity>
                        {onCreateQuoteCard ? (
                          <TouchableOpacity
                            style={styles.bubbleActionBtn}
                            onPress={() => {
                              onClose();
                              onCreateQuoteCard(
                                msg.content.slice(0, 260),
                                'Sermon Study Insight'
                              );
                            }}
                          >
                            <Ionicons
                              name="image-outline"
                              size={13}
                              color={COLORS.primary}
                            />
                            <Text
                              style={[
                                styles.bubbleActionText,
                                { color: COLORS.primary },
                              ]}
                            >
                              Quote Card
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}

            {loading ? (
              <View style={styles.thinkingRow}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.thinkingText}>Reading your sermon notes...</Text>
              </View>
            ) : null}

            {errorMsg ? (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color={COLORS.danger}
                />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              value={input}
              onChangeText={setInput}
              placeholder={
                mode === 'single'
                  ? 'Ask a question about this sermon...'
                  : 'Ask across all your saved sermons...'
              }
              placeholderTextColor={COLORS.inkMuted}
              multiline
              maxLength={600}
              onSubmitEditing={() => {
                if (Platform.OS === 'web') {
                  sendQuestion(input);
                }
              }}
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!input.trim() || loading) && styles.sendBtnDisabled,
              ]}
              onPress={() => sendQuestion(input)}
              disabled={!input.trim() || loading}
              accessibilityLabel="Send question"
            >
              <Ionicons name="send" size={17} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      <AiConsentModal
        visible={Boolean(pendingConsentQuestion)}
        onAccept={async () => {
          const q = pendingConsentQuestion;
          setPendingConsentQuestion(null);
          await grantAiConsent();
          if (q) {
            void sendQuestion(q, true);
          }
        }}
        onDecline={() => setPendingConsentQuestion(null)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    height: '86%',
    maxHeight: '92%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitleWrap: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  headerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clearBtn: {
    padding: 6,
  },
  closeBtn: {
    padding: 4,
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    padding: SPACING.md,
    gap: SPACING.sm,
    paddingBottom: SPACING.lg,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.sm,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  emptyHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
    maxWidth: 340,
  },
  suggestionsWrap: {
    width: '100%',
    gap: 8,
    marginTop: SPACING.md,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
  },
  suggestionText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 21,
  },
  userBubbleText: {
    color: COLORS.white,
  },
  assistantBubbleText: {
    color: COLORS.ink,
  },
  bubbleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  bubbleActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bubbleActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  thinkingText: {
    fontSize: 13,
    color: COLORS.inkSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.danger,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    paddingBottom: Platform.OS === 'ios' ? 24 : SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.ink,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
});
