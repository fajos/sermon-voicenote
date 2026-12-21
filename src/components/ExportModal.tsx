import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { publishSharedSermonLink } from '../services/api';
import {
  copySermonToClipboard,
  exportSermonMarkdown,
  exportSermonPdf,
  shareSermonToWhatsApp,
} from '../services/export';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { SermonNote } from '../types/sermon';

interface ExportModalProps {
  visible: boolean;
  sermon: SermonNote;
  onOpenQuoteCard?: () => void;
  onClose: () => void;
}

export function ExportModal({
  visible,
  sermon,
  onOpenQuoteCard,
  onClose,
}: ExportModalProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);

  const handlePublishLink = async () => {
    setBusyAction('link');
    setFeedback(null);
    try {
      const { url } = await publishSharedSermonLink(sermon);
      setPublishedUrl(url);
      await Clipboard.setStringAsync(url);
      if (Platform.OS !== 'web') {
        await Share.share({
          title: sermon.title,
          message: `${sermon.title}\nRead the sermon notes: ${url}`,
          url,
        });
      }
      setFeedback(`Share link copied: ${url}`);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to create share link.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>, doneMsg: string) => {
    setBusyAction(key);
    setFeedback(null);
    try {
      await fn();
      setFeedback(doneMsg);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.title}>Share & Export Note</Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close export menu">
              <Ionicons name="close" size={22} color={COLORS.inkSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle} numberOfLines={1}>
            {sermon.title}
          </Text>

          <View style={styles.options}>
            <ExportRow
              icon="link-outline"
              iconColor={COLORS.badgeLangText}
              title="Shareable Church Link"
              subtitle={
                publishedUrl
                  ? publishedUrl
                  : 'Create a read-only web link to share with your whole congregation'
              }
              loading={busyAction === 'link'}
              onPress={handlePublishLink}
            />
            {onOpenQuoteCard ? (
              <ExportRow
                icon="image-outline"
                iconColor={COLORS.gold}
                title="Create Quote Card"
                subtitle="Branded graphic for WhatsApp Status & Instagram Stories"
                loading={false}
                onPress={() => {
                  onClose();
                  onOpenQuoteCard();
                }}
              />
            ) : null}
            <ExportRow
              icon="logo-whatsapp"
              iconColor="#15803D"
              title="Share to WhatsApp"
              subtitle="Formatted with bold headings, scriptures & prayer points"
              loading={busyAction === 'wa'}
              onPress={() =>
                runAction('wa', () => shareSermonToWhatsApp(sermon), 'Opened WhatsApp share.')
              }
            />
            <ExportRow
              icon="document-text-outline"
              iconColor={COLORS.primary}
              title="Export as PDF"
              subtitle="Clean editorial sermon sheet ready to print or send"
              loading={busyAction === 'pdf'}
              onPress={() =>
                runAction('pdf', () => exportSermonPdf(sermon), 'PDF export ready.')
              }
            />
            <ExportRow
              icon="code-slash-outline"
              iconColor={COLORS.gold}
              title="Export as Markdown (.md)"
              subtitle="Great for Notion, Obsidian, or personal archives"
              loading={busyAction === 'md'}
              onPress={() =>
                runAction('md', () => exportSermonMarkdown(sermon), 'Markdown file exported.')
              }
            />
            <ExportRow
              icon="copy-outline"
              iconColor={COLORS.ink}
              title="Copy Formatted Text"
              subtitle="Copy full structured sermon note to clipboard"
              loading={busyAction === 'copy'}
              onPress={() =>
                runAction('copy', () => copySermonToClipboard(sermon), 'Copied to clipboard!')
              }
            />
          </View>

          {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ExportRow({
  icon,
  iconColor,
  title,
  subtitle,
  loading,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  title: string;
  subtitle: string;
  loading: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.75}
    >
      <View style={styles.iconWrap}>
        {loading ? (
          <ActivityIndicator size="small" color={iconColor} />
        ) : (
          <Ionicons name={icon} size={22} color={iconColor} />
        )}
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={COLORS.inkMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.inkMuted,
    marginTop: 2,
    marginBottom: SPACING.lg,
  },
  options: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  rowSubtitle: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  feedback: {
    marginTop: SPACING.md,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.success,
  },
});
