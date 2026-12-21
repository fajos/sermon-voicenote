import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

const appLogo = require('../../assets/icon.png');

interface AppGateScreenProps {
  mode: 'maintenance' | 'update';
  message?: string;
  currentVersion?: string;
  minVersion?: string;
  iosStoreUrl?: string;
  androidStoreUrl?: string;
  onRetry: () => Promise<void>;
}

const DEFAULT_ANDROID_STORE =
  'https://play.google.com/store/apps/details?id=com.fajostech.sermonvoicenote';
const DEFAULT_IOS_STORE = 'https://apps.apple.com/';

export function AppGateScreen({
  mode,
  message,
  currentVersion,
  minVersion,
  iosStoreUrl,
  androidStoreUrl,
  onRetry,
}: AppGateScreenProps) {
  const [retrying, setRetrying] = useState(false);

  const isUpdate = mode === 'update';

  const handleOpenStore = () => {
    const url =
      Platform.OS === 'ios'
        ? iosStoreUrl?.trim() || DEFAULT_IOS_STORE
        : androidStoreUrl?.trim() || DEFAULT_ANDROID_STORE;
    void Linking.openURL(url);
  };

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Image source={appLogo} style={styles.logo} />
        <View style={styles.badge}>
          <Ionicons
            name={isUpdate ? 'cloud-download-outline' : 'construct-outline'}
            size={15}
            color={COLORS.primary}
          />
          <Text style={styles.badgeText}>
            {isUpdate ? 'Update Available' : 'Maintenance'}
          </Text>
        </View>

        <Text style={styles.title}>
          {isUpdate ? 'Update Required' : 'We’ll Be Right Back'}
        </Text>

        <Text style={styles.body}>
          {isUpdate
            ? `Please update Sermon Voicenote to version ${minVersion} or newer to continue. Your saved sermon notes on this device are completely safe.`
            : message?.trim() ||
              'Sermon Voicenote is undergoing brief maintenance to serve you better. Please check back shortly.'}
        </Text>

        {isUpdate && currentVersion ? (
          <Text style={styles.versionMeta}>
            Installed: v{currentVersion} · Required: v{minVersion}
          </Text>
        ) : null}

        {isUpdate ? (
          <TouchableOpacity style={styles.primaryBtn} onPress={handleOpenStore}>
            <Ionicons name="open-outline" size={18} color={COLORS.white} />
            <Text style={styles.primaryBtnText}>
              {Platform.OS === 'ios' ? 'Update on App Store' : 'Update on Google Play'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleRetry}
            disabled={retrying}
          >
            {retrying ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="refresh-outline" size={18} color={COLORS.white} />
                <Text style={styles.primaryBtnText}>Check Again</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  logo: {
    width: 76,
    height: 76,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 21,
  },
  versionMeta: {
    fontSize: 12,
    color: COLORS.inkMuted,
    fontWeight: '600',
  },
  primaryBtn: {
    marginTop: 6,
    width: '100%',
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
