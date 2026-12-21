import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { BiblePassageResult, fetchBiblePassage } from '../services/api';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { ScriptureReference } from '../types/sermon';

interface BibleVerseModalProps {
  scripture: ScriptureReference | null;
  onClose: () => void;
  onCreateQuoteCard?: (text: string, sublabel: string) => void;
}

const TRANSLATIONS: Array<{ id: 'web' | 'kjv' | 'bbe' | 'asv'; label: string }> = [
  { id: 'web', label: 'WEB' },
  { id: 'kjv', label: 'KJV' },
  { id: 'bbe', label: 'BBE' },
  { id: 'asv', label: 'ASV' },
];

export function BibleVerseModal({
  scripture,
  onClose,
  onCreateQuoteCard,
}: BibleVerseModalProps) {
  const [translation, setTranslation] = useState<'web' | 'kjv' | 'bbe' | 'asv'>('web');
  const [loading, setLoading] = useState(false);
  const [passage, setPassage] = useState<BiblePassageResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!scripture) {
      setPassage(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setCopied(false);

    fetchBiblePassage(scripture.reference, translation)
      .then((res) => {
        if (!cancelled) setPassage(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setPassage(null);
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load Bible verse.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [scripture, translation]);

  const handleCopy = async () => {
    if (!scripture) return;
    const text = passage?.text || scripture.quote || '';
    if (!text) return;
    await Clipboard.setStringAsync(`"${text}" — ${passage?.reference || scripture.reference} (${translation.toUpperCase()})`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Modal
      visible={Boolean(scripture)}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.refTitle}>{scripture?.reference}</Text>
              <Text style={styles.transName}>
                {passage?.translation || translation.toUpperCase()}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close Bible reader">
              <Ionicons name="close" size={22} color={COLORS.inkSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.transRow}>
            {TRANSLATIONS.map((t) => {
              const active = translation === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.transChip, active && styles.transChipActive]}
                  onPress={() => setTranslation(t.id)}
                >
                  <Text
                    style={[
                      styles.transChipText,
                      active && styles.transChipTextActive,
                    ]}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView style={styles.bodyScroll}>
            {loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={styles.loadingText}>Loading Scripture...</Text>
              </View>
            ) : errorMsg ? (
              <View style={styles.errorWrap}>
                <Text style={styles.errorText}>{errorMsg}</Text>
                {scripture?.quote ? (
                  <Text style={styles.fallbackQuote}>“{scripture.quote}”</Text>
                ) : null}
              </View>
            ) : passage ? (
              <View style={styles.verseBody}>
                {passage.verses.length > 0 ? (
                  passage.verses.map((v) => (
                    <Text key={`${v.chapter}:${v.verse}`} style={styles.verseLine}>
                      <Text style={styles.verseNum}>{v.verse} </Text>
                      {v.text}
                    </Text>
                  ))
                ) : (
                  <Text style={styles.verseLine}>{passage.text}</Text>
                )}
              </View>
            ) : null}

            {scripture?.context ? (
              <View style={styles.contextCard}>
                <Text style={styles.contextHeading}>Sermon Context</Text>
                <Text style={styles.contextBody}>{scripture.context}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footerRow}>
            <TouchableOpacity style={styles.outlineBtn} onPress={handleCopy}>
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={16}
                color={COLORS.ink}
              />
              <Text style={styles.outlineBtnText}>
                {copied ? 'Copied!' : 'Copy Verse'}
              </Text>
            </TouchableOpacity>

            {onCreateQuoteCard && (passage?.text || scripture?.quote) ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => {
                  const txt = passage?.text || scripture?.quote || '';
                  const ref = `${passage?.reference || scripture?.reference} (${translation.toUpperCase()})`;
                  onClose();
                  onCreateQuoteCard(txt, ref);
                }}
              >
                <Ionicons name="image-outline" size={16} color={COLORS.white} />
                <Text style={styles.primaryBtnText}>Quote Card</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '82%',
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  transName: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  transRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  transChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  transChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  transChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  transChipTextActive: {
    color: COLORS.white,
  },
  bodyScroll: {
    maxHeight: 320,
  },
  loadingWrap: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  errorWrap: {
    backgroundColor: COLORS.surfaceWarm,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 8,
  },
  errorText: {
    fontSize: 13,
    color: COLORS.inkSecondary,
  },
  fallbackQuote: {
    fontSize: 15,
    fontStyle: 'italic',
    color: COLORS.ink,
    lineHeight: 22,
  },
  verseBody: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 8,
  },
  verseLine: {
    fontSize: 16,
    lineHeight: 25,
    color: COLORS.ink,
  },
  verseNum: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.gold,
  },
  contextCard: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.goldBg,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.gold,
    borderRadius: RADIUS.sm,
    padding: SPACING.md,
    gap: 4,
  },
  contextHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: '#78350F',
    textTransform: 'uppercase',
  },
  contextBody: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  outlineBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
});
