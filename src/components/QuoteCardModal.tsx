import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  QuoteCardThemeColors,
  shareQuoteCardImage,
} from '../services/quoteCardCapture';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { SermonNote } from '../types/sermon';
import { slugifyFilename } from '../utils/format';

const QUOTE_CARD_BRANDING = 'Made with Sermon Voicenote';

interface QuoteCardModalProps {
  visible: boolean;
  sermon: SermonNote;
  initialQuote?: string;
  initialSublabel?: string;
  onClose: () => void;
}

type CardThemeId = 'midnight' | 'burgundy' | 'ivory';

interface CardTheme extends QuoteCardThemeColors {
  id: CardThemeId;
}

const CARD_THEMES: CardTheme[] = [
  {
    id: 'midnight',
    label: 'Midnight Gold',
    bg: '#08101E',
    accent: '#F59E0B',
    text: '#FAF7F2',
    subtext: '#CBD5E1',
    border: '#D97706',
  },
  {
    id: 'burgundy',
    label: 'Warm Terracotta',
    bg: '#7C2D12',
    accent: '#FDE68A',
    text: '#FFFFFF',
    subtext: '#FED7AA',
    border: '#F59E0B',
  },
  {
    id: 'ivory',
    label: 'Ivory Journal',
    bg: '#FAF7F2',
    accent: '#9A3412',
    text: '#1C1917',
    subtext: '#57534E',
    border: '#D5C7B4',
  },
];

export function QuoteCardModal({
  visible,
  sermon,
  initialQuote,
  initialSublabel,
  onClose,
}: QuoteCardModalProps) {
  const suggestions = useMemo(() => {
    const list: Array<{ label: string; text: string; sublabel: string }> = [];
    sermon.keyTakeaways.forEach((t, idx) => {
      list.push({
        label: `Takeaway ${idx + 1}`,
        text: t,
        sublabel: sermon.title,
      });
    });
    sermon.scriptures.forEach((sc) => {
      if (sc.quote) {
        list.push({
          label: sc.reference,
          text: sc.quote,
          sublabel: sc.reference,
        });
      }
    });
    sermon.prayerPoints.forEach((p, idx) => {
      list.push({
        label: `Prayer ${idx + 1}`,
        text: p,
        sublabel: 'Prayer Declaration',
      });
    });
    if (list.length === 0 && sermon.summary) {
      list.push({
        label: 'Summary',
        text: sermon.summary,
        sublabel: sermon.title,
      });
    }
    return list;
  }, [sermon]);

  const [quoteText, setQuoteText] = useState(
    initialQuote || suggestions[0]?.text || sermon.title
  );
  const [sublabel, setSublabel] = useState(
    initialSublabel || suggestions[0]?.sublabel || sermon.title
  );
  const [themeId, setThemeId] = useState<CardThemeId>('midnight');
  const [exporting, setExporting] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof View> | null>(null);

  useEffect(() => {
    if (visible) {
      setQuoteText(initialQuote || suggestions[0]?.text || sermon.title);
      setSublabel(initialSublabel || suggestions[0]?.sublabel || sermon.title);
      setDoneMsg(null);
    }
  }, [visible, initialQuote, initialSublabel, suggestions, sermon.title]);

  const theme = CARD_THEMES.find((t) => t.id === themeId) ?? CARD_THEMES[0];
  const attribution = [sermon.preacher, sermon.church].filter(Boolean).join(' • ');

  const handleShareCard = async () => {
    const cleanQuote = quoteText.trim();
    if (!cleanQuote) return;
    setExporting(true);
    setDoneMsg(null);
    try {
      const msg = await shareQuoteCardImage({
        cardRef,
        quote: cleanQuote,
        sublabel: sublabel.trim(),
        attribution,
        theme,
        filename: slugifyFilename(sermon.title),
      });
      if (msg) setDoneMsg(msg);
    } catch (err) {
      setDoneMsg(
        err instanceof Error ? err.message : 'Unable to share quote card right now.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.title}>Shareable Quote Card</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={COLORS.inkSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.md }}>
            <View
              ref={cardRef}
              collapsable={false}
              style={[
                styles.previewCard,
                { backgroundColor: theme.bg, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.previewTag, { color: theme.accent }]}>
                SERMON QUOTE
              </Text>
              <Text style={[styles.previewQuote, { color: theme.text }]}>
                “{quoteText}”
              </Text>
              {sublabel ? (
                <Text style={[styles.previewSub, { color: theme.accent }]}>
                  {sublabel}
                </Text>
              ) : null}
              {attribution ? (
                <Text style={[styles.previewAttrib, { color: theme.subtext }]}>
                  {attribution}
                </Text>
              ) : null}
              <View style={[styles.previewFooter, { borderTopColor: theme.border }]}>
                <Text style={[styles.previewBrand, { color: theme.subtext }]}>
                  {QUOTE_CARD_BRANDING}
                </Text>
              </View>
            </View>

            <View style={styles.themeRow}>
              {CARD_THEMES.map((t) => {
                const active = t.id === themeId;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.themeChip, active && styles.themeChipActive]}
                    onPress={() => setThemeId(t.id)}
                  >
                    <View
                      style={[
                        styles.swatch,
                        { backgroundColor: t.bg, borderColor: t.border },
                      ]}
                    />
                    <Text
                      style={[
                        styles.themeChipText,
                        active && styles.themeChipTextActive,
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {suggestions.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {suggestions.map((s, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.suggestChip}
                    onPress={() => {
                      setQuoteText(s.text);
                      setSublabel(s.sublabel);
                    }}
                  >
                    <Text style={styles.suggestText}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}

            <TextInput
              style={styles.quoteInput}
              multiline
              value={quoteText}
              onChangeText={setQuoteText}
              placeholder="Edit quote text..."
              placeholderTextColor={COLORS.inkMuted}
            />

            {doneMsg ? <Text style={styles.doneText}>{doneMsg}</Text> : null}

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleShareCard}
              disabled={exporting}
            >
              {exporting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="share-social-outline" size={18} color={COLORS.white} />
                  <Text style={styles.primaryBtnText}>
                    {Platform.OS === 'web'
                      ? 'Download HD Quote Card (PNG)'
                      : 'Share Quote Card'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.52)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.ink },
  previewCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 2,
    padding: SPACING.xl,
    gap: 10,
  },
  previewTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  previewQuote: {
    fontSize: 18,
    lineHeight: 27,
    fontWeight: '600',
  },
  previewSub: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  previewAttrib: {
    fontSize: 12,
  },
  previewFooter: {
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 6,
  },
  previewBrand: {
    fontSize: 11,
    fontWeight: '600',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  themeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  themeChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  themeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  themeChipTextActive: {
    color: COLORS.primaryDark,
  },
  suggestChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  suggestText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  quoteInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    fontSize: 14,
    color: COLORS.ink,
    minHeight: 72,
  },
  doneText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.success,
    textAlign: 'center',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
