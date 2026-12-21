import React from 'react';
import {
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PRIVACY_POLICY_URL } from '../constants/legal';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

interface AiConsentModalProps {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

export function AiConsentModal({
  visible,
  onAccept,
  onDecline,
}: AiConsentModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDecline}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons name="shield-checkmark" size={28} color={COLORS.primary} />
          </View>

          <Text style={styles.title}>AI Processing Permission</Text>
          <Text style={styles.subtitle}>
            Before we process your sermon audio or notes, please review how your data is handled.
          </Text>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.bullets}
          >
            <View style={styles.bulletRow}>
              <Ionicons name="mic-outline" size={18} color={COLORS.primary} />
              <View style={styles.bulletBody}>
                <Text style={styles.bulletTitle}>What Data Is Sent</Text>
                <Text style={styles.bulletText}>
                  Sermon audio recordings you choose to transcribe, sermon transcripts/notes you structure, and questions you ask in Ask My Sermons.
                </Text>
              </View>
            </View>

            <View style={styles.bulletRow}>
              <Ionicons name="cloud-upload-outline" size={18} color={COLORS.primary} />
              <View style={styles.bulletBody}>
                <Text style={styles.bulletTitle}>Third-Party AI Provider</Text>
                <Text style={styles.bulletText}>
                  Data is transmitted securely over HTTPS through our server to{' '}
                  <Text style={styles.bold}>OpenAI</Text> strictly to transcribe speech, organize sermon notes, and answer your sermon study questions.
                </Text>
              </View>
            </View>

            <View style={styles.bulletRow}>
              <Ionicons name="lock-closed-outline" size={18} color={COLORS.primary} />
              <View style={styles.bulletBody}>
                <Text style={styles.bulletTitle}>Your Privacy & Control</Text>
                <Text style={styles.bulletText}>
                  We do not sell your content or retain audio files on our servers after transcription. You can still record and save audio offline without AI, and you can revoke this permission anytime in Preferences.
                </Text>
              </View>
            </View>
          </ScrollView>

          <TouchableOpacity
            style={styles.policyLink}
            onPress={() => Linking.openURL(PRIVACY_POLICY_URL)}
          >
            <Text style={styles.policyLinkText}>Read Full Privacy Policy</Text>
            <Ionicons name="open-outline" size={14} color={COLORS.primary} />
          </TouchableOpacity>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.declineBtn}
              onPress={onDecline}
              activeOpacity={0.8}
            >
              <Text style={styles.declineText}>Not Now</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.acceptBtn}
              onPress={onAccept}
              activeOpacity={0.85}
            >
              <Text style={styles.acceptText}>I Agree & Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.surfaceWarm,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
    marginBottom: SPACING.md,
  },
  scrollArea: {
    maxHeight: 280,
  },
  bullets: {
    gap: 12,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bulletBody: {
    flex: 1,
  },
  bulletTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 2,
  },
  bulletText: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
  bold: {
    fontWeight: '700',
    color: COLORS.ink,
  },
  policyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
  },
  policyLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  declineBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  acceptBtn: {
    flex: 1.4,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
});
