import React, { useEffect, useState } from 'react';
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
import { isAdminUserEmail } from '../services/adminApi';
import {
  UserQuota,
  deleteMyAccount,
  syncSubscriptionMetadata,
  syncUserProfile,
} from '../services/api';
import {
  LocalStoreSubscription,
  fetchLocalStoreSubscription,
} from '../services/purchases';
import {
  formatFirebaseAuthError,
  isFirebaseClientConfigured,
  sendResetEmail,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
} from '../services/firebase';
import { DEFAULT_SETTINGS } from '../storage/settings';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { AppSettings } from '../types/sermon';
import { LegalDocType } from './LegalScreen';

interface AccountScreenProps {
  userEmail: string | null;
  quota: UserQuota | null;
  settings: AppSettings;
  onRefreshQuota: () => Promise<void>;
  onQuotaUpdate: (quota: UserQuota | null) => void;
  onSaveSettings: (
    next: AppSettings,
    options?: { skipCloudSync?: boolean }
  ) => Promise<void>;
  onSignedOut: () => Promise<void>;
  onOpenPaywall: () => void;
  onOpenAdmin: () => void;
  onOpenLegal: (doc: LegalDocType) => void;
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

function formatExpiryDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPlanLabel(quota: UserQuota): string {
  if (quota.subscriptionProductId === 'pro_yearly') return 'PRO YEARLY';
  if (quota.subscriptionProductId === 'pro_monthly') return 'PRO MONTHLY';
  if (quota.subscriptionProductId === 'church_monthly') return 'CHURCH PLAN';
  return `${(quota.plan || 'free').toUpperCase()} PLAN`;
}

export function AccountScreen({
  userEmail,
  quota,
  settings = DEFAULT_SETTINGS,
  onRefreshQuota,
  onQuotaUpdate,
  onSaveSettings,
  onSignedOut,
  onOpenPaywall,
  onOpenAdmin,
  onOpenLegal,
  onBack,
}: AccountScreenProps) {
  const safeSettings = settings ?? DEFAULT_SETTINGS;
  const isAdmin = isAdminUserEmail(userEmail);
  const [localSub, setLocalSub] = useState<LocalStoreSubscription | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState(quota?.profile?.displayName || '');
  const [defaultChurch, setDefaultChurch] = useState(
    quota?.profile?.defaultChurch || safeSettings.defaultChurch || ''
  );
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const firebaseReady = isFirebaseClientConfigured();

  useEffect(() => {
    let active = true;
    fetchLocalStoreSubscription()
      .then((sub) => {
        if (!active || !sub) return;
        setLocalSub(sub);
        if (
          userEmail &&
          quota &&
          quota.plan !== 'free' &&
          sub.expiresAt &&
          (quota.subscriptionExpiresAt !== sub.expiresAt ||
            Boolean(quota.subscriptionCanceled) !== Boolean(sub.canceled) ||
            (sub.activeProductId && quota.subscriptionProductId !== sub.activeProductId))
        ) {
          void syncSubscriptionMetadata({
            productId: sub.activeProductId,
            expiresAt: sub.expiresAt,
            canceled: sub.canceled,
          })
            .then((updated) => {
              if (active && updated) onQuotaUpdate(updated);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userEmail, quota?.plan, quota?.subscriptionProductId]);

  const effectiveExpiresAt =
    localSub?.expiresAt || quota?.subscriptionExpiresAt || null;
  const effectiveCanceled =
    localSub?.canceled ?? quota?.subscriptionCanceled ?? false;

  // Sync form fields from cloud profile when signed-in user or cloud profile changes,
  // and clear all fields immediately when signed out.
  useEffect(() => {
    if (!userEmail) {
      setDisplayName('');
      setDefaultChurch('');
      return;
    }
    if (quota?.profile) {
      setDisplayName(quota.profile.displayName || '');
      setDefaultChurch(quota.profile.defaultChurch || '');
    }
  }, [userEmail, quota?.uid, quota?.profile?.displayName, quota?.profile?.defaultChurch]);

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

  const handleSaveCloudProfile = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSyncing(true);
    try {
      const trimmedName = displayName.trim();
      const trimmedChurch = defaultChurch.trim();
      const nextSettings: AppSettings = {
        ...safeSettings,
        defaultChurch: trimmedChurch,
      };
      // Save locally without triggering a competing cloud sync, then send one atomic profile update
      await onSaveSettings(nextSettings, { skipCloudSync: true });
      const updated = await syncUserProfile({
        displayName: trimmedName,
        defaultChurch: trimmedChurch,
        defaultLanguageProfile: nextSettings.defaultLanguageProfile,
        includeTranslations: nextSettings.includeTranslations,
      });
      if (updated) {
        onQuotaUpdate(updated);
        setDisplayName(updated.profile?.displayName ?? trimmedName);
        setDefaultChurch(updated.profile?.defaultChurch ?? trimmedChurch);
      }
      setInfoMsg('Profile synced to the cloud across your devices.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to sync profile right now.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const executeSignOut = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signOutUser();
      setDisplayName('');
      setDefaultChurch('');
      setEmail('');
      setPassword('');
      await onSignedOut();
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = () => {
    const message =
      'Sign out of your account? Your synced profile and session will be cleared from this device until you sign back in.';
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Sign Out?\n\n${message}`)) {
        void executeSignOut();
      }
      return;
    }

    Alert.alert('Sign Out?', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => {
          void executeSignOut();
        },
      },
    ]);
  };

  const executeAccountDeletion = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setDeleting(true);
    try {
      await deleteMyAccount();
      await signOutUser();
      setDisplayName('');
      setDefaultChurch('');
      await onSignedOut();
      setInfoMsg('Your account and cloud profile have been permanently deleted.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to delete account right now. Please try again.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteAccount = () => {
    const message =
      'This will permanently delete your Firebase login, synced profile, and remaining transcription credits. Local notes on this device will not be affected. This cannot be undone.';

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete Account?\n\n${message}`)) {
        void executeAccountDeletion();
      }
      return;
    }

    Alert.alert('Delete Account?', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete Permanently',
        style: 'destructive',
        onPress: () => {
          void executeAccountDeletion();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {userEmail ? 'Account & Cloud Profile' : 'Sign In'}
        </Text>
        <View style={{ width: 30 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!firebaseReady ? (
          <View style={styles.setupCard}>
            <Ionicons name="flame-outline" size={26} color={COLORS.gold} />
            <Text style={styles.setupTitle}>Firebase Setup Pending</Text>
            <Text style={styles.helperText}>
              Add your Firebase config variables (`EXPO_PUBLIC_FIREBASE_*`) and server service account (`FIREBASE_SERVICE_ACCOUNT_JSON`) in Vercel to enable sign-in and cloud profile sync.
            </Text>
          </View>
        ) : !userEmail ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              {authMode === 'signin' ? 'Sign In to Sync Your Profile' : 'Create a Free Account'}
            </Text>
            <Text style={styles.helperText}>
              All signed-in users automatically sync their profile preferences and transcription minutes across devices. You can also subscribe without an account.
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
            <View style={styles.passwordWrap}>
              <TextInput
                style={styles.passwordInput}
                value={password}
                onChangeText={setPassword}
                placeholder="Password (min. 6 characters)"
                placeholderTextColor={COLORS.inkMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword((v) => !v)}
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={COLORS.inkSecondary}
                />
              </TouchableOpacity>
            </View>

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
          <>
            <View style={styles.card}>
              <View style={styles.profileRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(displayName || userEmail).slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.emailText} numberOfLines={1}>
                    {displayName || userEmail}
                  </Text>
                  {displayName ? (
                    <Text style={styles.emailSubText} numberOfLines={1} selectable>
                      {userEmail}
                    </Text>
                  ) : null}
                  <View style={styles.syncRow}>
                    <Ionicons name="cloud-done-outline" size={13} color={COLORS.success} />
                    <Text style={styles.syncBadgeText}>Cloud profile sync active</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={handleSignOut} style={styles.signOutBtn}>
                  <Text style={styles.signOutText}>Sign Out</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.quotaPanel}>
                <View style={styles.quotaHeaderRow}>
                  <Text style={styles.quotaLabel}>Transcription Time Remaining</Text>
                  {quota ? (
                    <View style={styles.planPill}>
                      <Text style={styles.planPillText}>{formatPlanLabel(quota)}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.quotaBig}>
                  {quota ? formatMinutesAsHours(quota.remainingMinutes) : 'Loading...'}
                </Text>

                {quota && (quota.plan !== 'free' || localSub?.activeProductId) ? (
                  <View style={styles.expiryPill}>
                    <Ionicons
                      name={effectiveCanceled ? 'alert-circle-outline' : 'calendar-outline'}
                      size={13}
                      color={effectiveCanceled ? COLORS.danger : COLORS.primaryDark}
                    />
                    <Text
                      style={[
                        styles.expiryText,
                        effectiveCanceled && { color: COLORS.danger },
                      ]}
                    >
                      {formatExpiryDate(effectiveExpiresAt)
                        ? effectiveCanceled
                          ? `Canceled · Monthly plan expires ${formatExpiryDate(
                              effectiveExpiresAt
                            )}`
                          : `Monthly plan renews / expires ${formatExpiryDate(
                              effectiveExpiresAt
                            )}`
                        : effectiveCanceled
                        ? 'Subscription canceled'
                        : 'Active subscription'}
                    </Text>
                  </View>
                ) : null}

                {quota ? (
                  <View style={styles.quotaSplitRow}>
                    <View style={styles.quotaStat}>
                      <Text style={styles.quotaStatVal}>
                        {formatMinutesAsHours(quota.monthlyMinutes)}
                      </Text>
                      <Text style={styles.quotaStatLabel}>Monthly Plan</Text>
                      {formatExpiryDate(effectiveExpiresAt) &&
                      quota.monthlyMinutes > 0 ? (
                        <Text style={styles.quotaStatSub}>
                          Exp. {formatExpiryDate(effectiveExpiresAt)}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.quotaDivider} />
                    <View style={styles.quotaStat}>
                      <Text style={styles.quotaStatVal}>
                        {formatMinutesAsHours(quota.topupMinutes)}
                      </Text>
                      <Text style={styles.quotaStatLabel}>Top-Up Credits</Text>
                      <Text style={styles.quotaStatSub}>Never expires</Text>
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

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Synced Profile Details</Text>
              <Text style={styles.helperText}>
                Changes sync automatically to your cloud profile so your preferences follow you across devices.
              </Text>

              <Text style={styles.fieldLabel}>Display Name</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={COLORS.inkMuted}
              />

              <Text style={styles.fieldLabel}>Home Church</Text>
              <TextInput
                style={styles.input}
                value={defaultChurch}
                onChangeText={setDefaultChurch}
                placeholder="e.g. Grace Chapel"
                placeholderTextColor={COLORS.inkMuted}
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
                style={[styles.primaryBtn, syncing && styles.btnDisabled]}
                onPress={handleSaveCloudProfile}
                disabled={syncing || deleting}
              >
                {syncing ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>Save & Sync Profile</Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.dangerCard}>
              <Text style={styles.dangerTitle}>Danger Zone</Text>
              <Text style={styles.helperText}>
                Permanently remove your account, Firebase authentication credentials, and synced cloud profile.
              </Text>
              <TouchableOpacity
                style={[styles.deleteAccountBtn, deleting && styles.btnDisabled]}
                onPress={handleConfirmDeleteAccount}
                disabled={deleting || syncing}
              >
                {deleting ? (
                  <ActivityIndicator color={COLORS.danger} />
                ) : (
                  <>
                    <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                    <Text style={styles.deleteAccountText}>Delete Account</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </>
        )}

        {isAdmin ? (
          <TouchableOpacity style={styles.adminCard} onPress={onOpenAdmin}>
            <View style={styles.adminIcon}>
              <Ionicons name="shield-checkmark" size={20} color={COLORS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminTitle}>Admin Dashboard</Text>
              <Text style={styles.upgradeSub}>
                Manage users, adjust minutes/plans, and update system_config live.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.ink} />
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity style={styles.upgradeCard} onPress={onOpenPaywall}>
          <View style={styles.upgradeIcon}>
            <Ionicons name="sparkles" size={20} color={COLORS.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.upgradeTitle}>View Plans & Credit Packs</Text>
            <Text style={styles.upgradeSub}>
              Upgrade to Personal Pro or buy non-expiring hours — no sign-in required.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
        </TouchableOpacity>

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
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
    marginTop: 4,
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
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.ink,
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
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
    backgroundColor: COLORS.successBg,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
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
  emailSubText: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 1,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  syncBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.success,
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
  quotaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  planPill: {
    backgroundColor: COLORS.badgeLangBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  planPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.badgeLangText,
  },
  expiryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginTop: 2,
  },
  expiryText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  quotaStatSub: {
    fontSize: 10,
    color: COLORS.inkMuted,
    marginTop: 1,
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
  upgradeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: '#F7C9B6',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },
  adminCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },
  adminIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  upgradeIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upgradeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  upgradeSub: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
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
  dangerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  dangerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.danger,
  },
  deleteAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    marginTop: 4,
  },
  deleteAccountText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
  },
});
