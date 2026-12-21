import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RemoteSystemConfig, UserQuota } from '../services/api';
import {
  CREDIT_PACK_PRODUCTS,
  PaywallProduct,
  PlanProductId,
  SUBSCRIPTION_PRODUCTS,
  purchaseProduct,
  restorePurchases,
} from '../services/purchases';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { LegalDocType } from './LegalScreen';

const appLogo = require('../../assets/icon.png');

interface PaywallScreenProps {
  userEmail: string | null;
  quota: UserQuota | null;
  remoteConfig: RemoteSystemConfig | null;
  onQuotaUpdate: (quota: UserQuota | null) => void;
  onOpenLegal: (doc: LegalDocType) => void;
  onOpenSignIn: () => void;
  onBack: () => void;
}

const FEATURES = [
  'Record & import 60–120+ minute sermons in 20+ global languages & mixes',
  'Automatic structured notes: summary, takeaways, scriptures & prayer points',
  'Export clean sermon sheets to WhatsApp, PDF & Markdown',
  'No account required to subscribe — optional sign-in syncs your profile',
];

export function PaywallScreen({
  userEmail,
  quota,
  remoteConfig,
  onQuotaUpdate,
  onOpenLegal,
  onOpenSignIn,
  onBack,
}: PaywallScreenProps) {
  const [selectedId, setSelectedId] = useState<PlanProductId>('pro_yearly');
  const [guestEmail, setGuestEmail] = useState('');
  const [busy, setBusy] = useState<'purchase' | 'restore' | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(
    null
  );

  const useWebNgn =
    Platform.OS === 'web' &&
    (remoteConfig?.paystackCurrency || 'NGN').toUpperCase() === 'NGN';

  const formatNgn = (amount: number) => `₦${Math.round(amount).toLocaleString()}`;

  // Apply live Firestore system_config/app prices (clean NGN on Paystack Web, USD on App Store/Play)
  const subscriptions: PaywallProduct[] = SUBSCRIPTION_PRODUCTS.map((p) => {
    if (useWebNgn) {
      if (p.id === 'pro_yearly') {
        return { ...p, priceLabel: formatNgn(remoteConfig?.proYearlyNgn ?? 45000) };
      }
      if (p.id === 'pro_monthly') {
        return { ...p, priceLabel: formatNgn(remoteConfig?.proMonthlyNgn ?? 4500) };
      }
      if (p.id === 'church_monthly') {
        return { ...p, priceLabel: formatNgn(remoteConfig?.churchMonthlyNgn ?? 25000) };
      }
      return p;
    }
    if (!remoteConfig) return p;
    if (p.id === 'pro_yearly') {
      return { ...p, priceLabel: remoteConfig.proYearlyPriceLabel || p.priceLabel };
    }
    if (p.id === 'pro_monthly') {
      return { ...p, priceLabel: remoteConfig.proMonthlyPriceLabel || p.priceLabel };
    }
    if (p.id === 'church_monthly') {
      return { ...p, priceLabel: remoteConfig.churchMonthlyPriceLabel || p.priceLabel };
    }
    return p;
  });

  const creditPacks: PaywallProduct[] = CREDIT_PACK_PRODUCTS.map((p) => {
    if (useWebNgn) {
      if (p.id === 'pack_5h') {
        return { ...p, priceLabel: formatNgn(remoteConfig?.pack5hNgn ?? 3000) };
      }
      if (p.id === 'pack_15h') {
        return { ...p, priceLabel: formatNgn(remoteConfig?.pack15hNgn ?? 7500) };
      }
      if (p.id === 'pack_40h') {
        return { ...p, priceLabel: formatNgn(remoteConfig?.pack40hNgn ?? 16000) };
      }
      return p;
    }
    if (!remoteConfig) return p;
    if (p.id === 'pack_5h') {
      return { ...p, priceLabel: remoteConfig.pack5hPriceLabel || p.priceLabel };
    }
    if (p.id === 'pack_15h') {
      return { ...p, priceLabel: remoteConfig.pack15hPriceLabel || p.priceLabel };
    }
    if (p.id === 'pack_40h') {
      return { ...p, priceLabel: remoteConfig.pack40hPriceLabel || p.priceLabel };
    }
    return p;
  });

  const allProducts: PaywallProduct[] = [...subscriptions, ...creditPacks];
  const selectedProduct =
    allProducts.find((p) => p.id === selectedId) ?? subscriptions[0];

  const handleContinue = async () => {
    setBusy('purchase');
    setStatusMsg(null);
    try {
      const res = await purchaseProduct(selectedProduct, {
        email: userEmail || guestEmail.trim(),
      });
      if (res.quota) onQuotaUpdate(res.quota);
      setStatusMsg({ text: res.message, isError: !res.ok });
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    setBusy('restore');
    setStatusMsg(null);
    try {
      const res = await restorePurchases();
      if (res.quota !== undefined) onQuotaUpdate(res.quota);
      setStatusMsg({ text: res.message, isError: !res.ok });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.closeBtn} accessibilityLabel="Close paywall">
          <Ionicons name="close" size={24} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Upgrade Sermon Voicenote</Text>
        <TouchableOpacity
          onPress={handleRestore}
          disabled={Boolean(busy)}
          style={styles.restoreHeaderBtn}
        >
          <Text style={styles.restoreHeaderText}>Restore</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Image source={appLogo} style={styles.heroLogo} />
          <Text style={styles.heroTitle}>Capture Every Word of the Sermon</Text>
          <Text style={styles.heroSubtitle}>
            Multilingual voice-to-text, scripture detection, and structured notes — ready right after service.
          </Text>
          {quota ? (
            <View style={styles.currentBalancePill}>
              <Ionicons name="time-outline" size={14} color={COLORS.primary} />
              <Text style={styles.currentBalanceText}>
                Current balance: {Math.round(quota.remainingMinutes)} min ({quota.plan.toUpperCase()})
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.featuresCard}>
          {FEATURES.map((feat) => (
            <View key={feat} style={styles.featureRow}>
              <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
              <Text style={styles.featureText}>{feat}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.groupHeading}>Subscriptions</Text>
        <View style={styles.planList}>
          {subscriptions.map((product) => {
            const selected = product.id === selectedId;
            return (
              <TouchableOpacity
                key={product.id}
                style={[styles.planCard, selected && styles.planCardSelected]}
                onPress={() => setSelectedId(product.id)}
                activeOpacity={0.85}
              >
                <View style={styles.planTopRow}>
                  <View style={styles.planNameRow}>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={selected ? COLORS.primary : COLORS.inkMuted}
                    />
                    <Text style={styles.planName}>{product.name}</Text>
                    {product.highlight ? (
                      <View style={styles.saveBadge}>
                        <Text style={styles.saveBadgeText}>{product.highlight}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.priceWrap}>
                    <Text style={styles.planPrice}>{product.priceLabel}</Text>
                    <Text style={styles.planPeriod}>{product.periodLabel}</Text>
                  </View>
                </View>
                <Text style={styles.planDesc}>{product.description}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.groupHeading}>Pay-As-You-Go Credit Packs</Text>
        <Text style={styles.groupSub}>
          No subscription required. Credits never expire and work alongside any plan.
        </Text>
        <View style={styles.packRow}>
          {creditPacks.map((pack) => {
            const selected = pack.id === selectedId;
            return (
              <TouchableOpacity
                key={pack.id}
                style={[styles.packCard, selected && styles.planCardSelected]}
                onPress={() => setSelectedId(pack.id)}
                activeOpacity={0.85}
              >
                {pack.highlight ? (
                  <View style={styles.packBadge}>
                    <Text style={styles.packBadgeText}>{pack.highlight}</Text>
                  </View>
                ) : null}
                <Text style={styles.packHours}>{pack.name}</Text>
                <Text style={styles.packPrice}>{pack.priceLabel}</Text>
                <Text style={styles.packSub}>{pack.description}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {statusMsg ? (
          <View
            style={[
              styles.statusBox,
              statusMsg.isError ? styles.statusBoxWarn : styles.statusBoxOk,
            ]}
          >
            <Ionicons
              name={statusMsg.isError ? 'information-circle-outline' : 'checkmark-circle'}
              size={18}
              color={statusMsg.isError ? COLORS.primaryDark : COLORS.success}
            />
            <Text
              style={[
                styles.statusText,
                { color: statusMsg.isError ? COLORS.primaryDark : COLORS.success },
              ]}
            >
              {statusMsg.text}
            </Text>
          </View>
        ) : null}

        {Platform.OS === 'web' && !userEmail ? (
          <View style={styles.emailFieldWrap}>
            <Text style={styles.emailFieldLabel}>
              Email for Paystack receipt (no account required)
            </Text>
            <TextInput
              style={styles.emailInput}
              value={guestEmail}
              onChangeText={setGuestEmail}
              placeholder="you@example.com"
              placeholderTextColor={COLORS.inkMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.ctaBtn, Boolean(busy) && styles.btnDisabled]}
          onPress={handleContinue}
          disabled={Boolean(busy)}
          activeOpacity={0.85}
        >
          {busy === 'purchase' ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.ctaBtnText}>
              Continue — {selectedProduct.priceLabel}{' '}
              {selectedProduct.kind === 'subscription'
                ? selectedProduct.periodLabel
                : `(${selectedProduct.name})`}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.restoreBtn}
          onPress={handleRestore}
          disabled={Boolean(busy)}
        >
          {busy === 'restore' ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : (
            <Text style={styles.restoreBtnText}>Restore Purchases</Text>
          )}
        </TouchableOpacity>

        {!userEmail ? (
          <TouchableOpacity style={styles.syncHintCard} onPress={onOpenSignIn}>
            <Ionicons name="cloud-outline" size={18} color={COLORS.inkSecondary} />
            <Text style={styles.syncHintText}>
              Want to sync your profile across devices?{' '}
              <Text style={styles.syncHintLink}>Sign in (optional)</Text>
            </Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.legalLinksRow}>
          <TouchableOpacity onPress={() => onOpenLegal('privacy')}>
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </TouchableOpacity>
          <Text style={styles.legalDot}>•</Text>
          <TouchableOpacity onPress={() => onOpenLegal('terms')}>
            <Text style={styles.legalLink}>Terms of Use</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.disclosure}>
          Subscriptions automatically renew unless canceled at least 24 hours before the end of the current period. Payment will be charged to your billing account at confirmation of purchase. Manage or cancel anytime in your account settings.
        </Text>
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
  closeBtn: { padding: 4 },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  restoreHeaderBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  restoreHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 48,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    gap: 8,
  },
  heroLogo: {
    width: 68,
    height: 68,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 460,
  },
  currentBalancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    marginTop: 4,
  },
  currentBalanceText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  featuresCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  featureText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.ink,
    lineHeight: 19,
  },
  groupHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 4,
  },
  groupSub: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: -6,
  },
  planList: {
    gap: SPACING.sm,
  },
  planCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 6,
  },
  planCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  planTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  planNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    flexWrap: 'wrap',
  },
  planName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  saveBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  saveBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '800',
  },
  priceWrap: {
    alignItems: 'flex-end',
  },
  planPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
  planPeriod: {
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  planDesc: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    lineHeight: 17,
    paddingLeft: 28,
  },
  packRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  packCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    gap: 3,
  },
  packBadge: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    marginBottom: 2,
  },
  packBadgeText: {
    color: COLORS.white,
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  packHours: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  packPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
  packSub: {
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  statusBoxOk: {
    backgroundColor: COLORS.successBg,
    borderColor: '#BBF7D0',
  },
  statusBoxWarn: {
    backgroundColor: COLORS.surfaceWarm,
    borderColor: COLORS.borderStrong,
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  ctaBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  emailFieldWrap: {
    gap: 6,
  },
  emailFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  emailInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.ink,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  ctaBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  restoreBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  restoreBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  syncHintCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
  },
  syncHintText: {
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  syncHintLink: {
    fontWeight: '700',
    color: COLORS.primary,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: 2,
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
  disclosure: {
    fontSize: 11,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
});
