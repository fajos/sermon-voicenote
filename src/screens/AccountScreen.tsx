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
import { UserQuota } from '../services/api';
import {
  formatFirebaseAuthError,
  isFirebaseClientConfigured,
  sendResetEmail,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
} from '../services/firebase';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

interface AccountScreenProps {
  userEmail: string | null;
  quota: UserQuota | null;
  onRefreshQuota: () => Promise<void>;
  onBack: () => void;
}

type AuthMode = 'signin' | 'signup';

function formatMinutesAsHours(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  if (hrs === 0) return `${rem} min`;
  if (rem === 0) return `${hrs} hr${hrs === 1 ? '' : 's'}`;
  return `${hrs}h ${rem}m`;
}

export function AccountScreen({
  userEmail,
  quota,
  onRefreshQuota,
  onBack,
}: AccountScreenProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [selectedPlanNote, setSelectedPlanNote] = useState<string | null>(null);

  const firebaseReady = isFirebaseClientConfigured();

  const handleSubmitAuth = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }

    setBusy(true);
    try {
      if (authMode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
      await onRefreshQuota();
      setEmail('');
      setPassword('');
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Enter your email address first to receive a password reset link.');
      return;
    }
    setBusy(true);
    try {
      await sendResetEmail(email);
      setInfoMsg('Password reset link sent! Check your inbox.');
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutUser();
    } finally {
      setBusy(false);
    }
  };

  const handlePlanPress = (planName: string) => {
    setSelectedPlanNote(
      `${planName} selected — connect Paystack, Stripe, or RevenueCat webhooks to activate live checkout.`
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Account & Minutes</Text>
        <View style={{ width: 30 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!firebaseReady ? (
          <View style={styles.setupCard}>
            <Ionicons name="flame-outline" size={26} color={COLORS.gold} />
            <Text style={styles.setupTitle}>Firebase Setup Pending</Text>
            <Text style={styles.helperText}>
              Add your Firebase web config keys (`EXPO_PUBLIC_FIREBASE_*`) and server service account (`FIREBASE_SERVICE_ACCOUNT_JSON`) in Vercel Environment Variables to enable user sign-in and minute-quota enforcement.
            </Text>
          </View>
        ) : !userEmail ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              {authMode === 'signin' ? 'Sign In to Sermon Voicenote' : 'Create Your Account'}
            </Text>
            <Text style={styles.helperText}>
              New accounts start with 90 free sermon transcription minutes. Your notes stay private on your device.
            </Text>

            <View style={styles.modeTabs}>
              <TouchableOpacity
                style={[styles.modeTab, authMode === 'signin' && styles.modeTabActive]}
                onPress={() => {
                  setAuthMode('signin');
                  setErrorMsg(null);
                }}
              >
                <Text
                  style={[
                    styles.modeTabText,
                    authMode === 'signin' && styles.modeTabTextActive,
                  ]}
                >
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeTab, authMode === 'signup' && styles.modeTabActive]}
                onPress={() => {
                  setAuthMode('signup');
                  setErrorMsg(null);
                }}
              >
                <Text
                  style={[
                    styles.modeTabText,
                    authMode === 'signup' && styles.modeTabTextActive,
                  ]}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="Email address"
              placeholderTextColor={COLORS.inkMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Password (min. 6 characters)"
              placeholderTextColor={COLORS.inkMuted}
              secureTextEntry
            />

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {infoMsg ? (
              <View style={styles.infoBox}>
                <Ionicons name="checkmark-circle" size={16} color={COLORS.success} />
                <Text style={styles.infoText}>{infoMsg}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.primaryBtn, busy && styles.btnDisabled]}
              onPress={handleSubmitAuth}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {authMode === 'signin' ? 'Sign In' : 'Create Free Account'}
                </Text>
              )}
            </TouchableOpacity>

            {authMode === 'signin' ? (
              <TouchableOpacity onPress={handleResetPassword} style={styles.linkBtn}>
                <Text style={styles.linkText}>Forgot password?</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.profileRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {userEmail.slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.emailText} numberOfLines={1}>
                  {userEmail}
                </Text>
                <View style={styles.planBadge}>
                  <Text style={styles.planBadgeText}>
                    {(quota?.plan || 'free').toUpperCase()} PLAN
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleSignOut} style={styles.signOutBtn}>
                <Text style={styles.signOutText}>Sign Out</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.quotaPanel}>
              <Text style={styles.quotaLabel}>Transcription Time Remaining</Text>
              <Text style={styles.quotaBig}>
                {quota ? formatMinutesAsHours(quota.remainingMinutes) : 'Loading...'}
              </Text>
              {quota ? (
                <View style={styles.quotaSplitRow}>
                  <View style={styles.quotaStat}>
                    <Text style={styles.quotaStatVal}>
                      {formatMinutesAsHours(quota.monthlyMinutes)}
                    </Text>
                    <Text style={styles.quotaStatLabel}>Monthly Plan</Text>
                  </View>
                  <View style={styles.quotaDivider} />
                  <View style={styles.quotaStat}>
                    <Text style={styles.quotaStatVal}>
                      {formatMinutesAsHours(quota.topupMinutes)}
                    </Text>
                    <Text style={styles.quotaStatLabel}>Top-Up Credits</Text>
                  </View>
                  <View style={styles.quotaDivider} />
                  <View style={styles.quotaStat}>
                    <Text style={styles.quotaStatVal}>
                      {formatMinutesAsHours(quota.totalMinutesUsed)}
                    </Text>
                    <Text style={styles.quotaStatLabel}>Used Total</Text>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Subscriptions</Text>
          <Text style={styles.helperText}>
            Best for weekly churchgoers and Bible study leaders. Monthly minutes refill automatically.
          </Text>

          <TouchableOpacity
            style={[styles.planCard, styles.planCardFeatured]}
            onPress={() => handlePlanPress('Personal Pro Monthly')}
          >
            <View style={styles.planTopRow}>
              <Text style={styles.planName}>Personal Pro</Text>
              <Text style={styles.planPrice}>$6.99 / mo</Text>
            </View>
            <Text style={styles.planSub}>
              15 hours / month · ₦4,500/mo regional · Audio import + PDF/WhatsApp export
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.planCard}
            onPress={() => handlePlanPress('Church / Ministry Plan')}
          >
            <View style={styles.planTopRow}>
              <Text style={styles.planName}>Church / Ministry</Text>
              <Text style={styles.planPrice}>$39 / mo</Text>
            </View>
            <Text style={styles.planSub}>
              40 hours / month · Record once, share bilingual structured notes with your congregation
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Pay-As-You-Go Credit Packs</Text>
          <Text style={styles.helperText}>
            No subscription required. Credits never expire and roll over indefinitely.
          </Text>

          <View style={styles.packRow}>
            <TouchableOpacity
              style={styles.packCard}
              onPress={() => handlePlanPress('5 Hours Credit Pack')}
            >
              <Text style={styles.packHours}>5 Hours</Text>
              <Text style={styles.packPrice}>$4.99</Text>
              <Text style={styles.packRegional}>₦3,000</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.packCard, styles.planCardFeatured]}
              onPress={() => handlePlanPress('15 Hours Credit Pack')}
            >
              <Text style={styles.packHours}>15 Hours</Text>
              <Text style={styles.packPrice}>$11.99</Text>
              <Text style={styles.packRegional}>₦7,500</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.packCard}
              onPress={() => handlePlanPress('40 Hours Conference Pack')}
            >
              <Text style={styles.packHours}>40 Hours</Text>
              <Text style={styles.packPrice}>$24.99</Text>
              <Text style={styles.packRegional}>₦16,000</Text>
            </TouchableOpacity>
          </View>

          {selectedPlanNote ? (
            <View style={styles.infoBox}>
              <Ionicons name="information-circle-outline" size={16} color={COLORS.primary} />
              <Text style={[styles.infoText, { color: COLORS.primaryDark }]}>
                {selectedPlanNote}
              </Text>
            </View>
          ) : null}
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
  backBtn: { padding: 4 },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
    paddingBottom: 48,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  setupCard: {
    backgroundColor: COLORS.goldBg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  setupTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#78350F',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  helperText: {
    fontSize: 12,
    color: COLORS.inkMuted,
    lineHeight: 18,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
    marginTop: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: COLORS.primary,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  modeTabTextActive: {
    color: COLORS.white,
  },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.ink,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  linkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerBg,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceWarm,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.success,
    lineHeight: 17,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '800',
  },
  emailText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  planBadge: {
    alignSelf: 'flex-start',
    marginTop: 3,
    backgroundColor: COLORS.badgeLangBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  planBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.badgeLangText,
  },
  signOutBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  quotaPanel: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.surfaceWarm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    alignItems: 'center',
  },
  quotaLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  quotaBig: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.primary,
    marginVertical: 4,
  },
  quotaSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  quotaStat: {
    flex: 1,
    alignItems: 'center',
  },
  quotaStatVal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  quotaStatLabel: {
    fontSize: 11,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  quotaDivider: {
    width: 1,
    height: 24,
    backgroundColor: COLORS.border,
  },
  planCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    backgroundColor: COLORS.background,
    gap: 4,
  },
  planCardFeatured: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  planTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  planName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  planPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
  },
  planSub: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    lineHeight: 17,
  },
  packRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  packCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    backgroundColor: COLORS.background,
    gap: 2,
  },
  packHours: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink,
  },
  packPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
  },
  packRegional: {
    fontSize: 11,
    color: COLORS.inkMuted,
  },
});
