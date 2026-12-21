import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AccountScreen } from './src/screens/AccountScreen';
import { LegalDocType, LegalScreen } from './src/screens/LegalScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { PaywallScreen } from './src/screens/PaywallScreen';
import { RecordScreen } from './src/screens/RecordScreen';
import { SermonDetailScreen } from './src/screens/SermonDetailScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import {
  RemoteSystemConfig,
  UserQuota,
  fetchAccountStatus,
  fetchRemoteSystemConfig,
  syncUserProfile,
} from './src/services/api';
import { subscribeAuthState } from './src/services/firebase';
import { syncPurchaseUser } from './src/services/purchases';
import { deleteSermon, listSermons, saveSermon } from './src/storage/database';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from './src/storage/settings';
import { COLORS } from './src/theme/theme';
import { AppSettings, SermonNote } from './src/types/sermon';

type Route =
  | { name: 'library' }
  | { name: 'record' }
  | { name: 'detail'; sermonId: string }
  | { name: 'settings' }
  | { name: 'account' }
  | { name: 'paywall' }
  | { name: 'legal'; doc: LegalDocType; returnTo: 'paywall' | 'account' | 'settings' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [sermons, setSermons] = useState<SermonNote[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [route, setRoute] = useState<Route>({ name: 'library' });
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [quota, setQuota] = useState<UserQuota | null>(null);
  const [remoteConfig, setRemoteConfig] = useState<RemoteSystemConfig | null>(null);

  const refreshSermons = useCallback(async () => {
    const items = await listSermons();
    setSermons(items);
  }, []);

  const refreshQuota = useCallback(async () => {
    try {
      const res = await fetchAccountStatus();
      setQuota(res.quota);

      // Sync cloud profile preferences down to device for all signed-in users
      if (res.quota?.profile) {
        const cloud = res.quota.profile;
        setSettings((prev) => {
          const merged: AppSettings = {
            defaultChurch: cloud.defaultChurch || prev.defaultChurch,
            defaultLanguageProfile:
              cloud.defaultLanguageProfile || prev.defaultLanguageProfile,
            includeTranslations:
              typeof cloud.includeTranslations === 'boolean'
                ? cloud.includeTranslations
                : prev.includeTranslations,
          };
          void saveSettings(merged);
          return merged;
        });
      }
    } catch {
      // Keep last known quota when offline
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      setUserEmail(user?.email ?? null);
      void syncPurchaseUser(user?.uid ?? null);
      if (user) {
        void refreshQuota();
      } else {
        setQuota(null);
      }
    });
    return unsub;
  }, [refreshQuota]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [loadedSettings, loadedSermons, loadedConfig] = await Promise.all([
          loadSettings(),
          listSermons(),
          fetchRemoteSystemConfig(),
        ]);
        if (mounted) {
          setSettings(loadedSettings);
          setSermons(loadedSermons);
          setRemoteConfig(loadedConfig);
        }
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSaveSettings = async (
    next: AppSettings,
    options?: { skipCloudSync?: boolean }
  ) => {
    await saveSettings(next);
    setSettings(next);
    // Sync preferences to cloud profile automatically for all signed-in users
    if (userEmail && !options?.skipCloudSync) {
      syncUserProfile({
        defaultChurch: next.defaultChurch,
        defaultLanguageProfile: next.defaultLanguageProfile,
        includeTranslations: next.includeTranslations,
      })
        .then((updated) => {
          if (updated) setQuota(updated);
        })
        .catch(() => {});
    }
  };

  const handleSignedOut = async () => {
    setUserEmail(null);
    setQuota(null);
    setSettings({ ...DEFAULT_SETTINGS });
    await saveSettings({ ...DEFAULT_SETTINGS });
    await syncPurchaseUser(null);
  };

  const handleCreatedSermon = async (sermon: SermonNote) => {
    await refreshSermons();
    setRoute({ name: 'detail', sermonId: sermon.id });
  };

  const handleUpdateSermon = async (updated: SermonNote) => {
    await saveSermon(updated);
    await refreshSermons();
  };

  const handleDeleteSermon = async (id: string) => {
    await deleteSermon(id);
    await refreshSermons();
    setRoute({ name: 'library' });
  };

  const activeSermon =
    route.name === 'detail'
      ? sermons.find((s) => s.id === route.sermonId) ?? null
      : null;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" />
        {!ready ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : route.name === 'library' ? (
          <LibraryScreen
            sermons={sermons}
            userEmail={userEmail}
            quota={quota}
            onSelectSermon={(s) => setRoute({ name: 'detail', sermonId: s.id })}
            onStartRecord={() => setRoute({ name: 'record' })}
            onOpenPaywall={() => setRoute({ name: 'paywall' })}
            onOpenAccount={() => setRoute({ name: 'account' })}
            onOpenSettings={() => setRoute({ name: 'settings' })}
          />
        ) : route.name === 'record' ? (
          <RecordScreen
            settings={settings}
            onCreated={handleCreatedSermon}
            onQuotaUpdate={setQuota}
            onBack={() => setRoute({ name: 'library' })}
          />
        ) : route.name === 'detail' && activeSermon ? (
          <SermonDetailScreen
            sermon={activeSermon}
            settings={settings}
            onUpdate={handleUpdateSermon}
            onDelete={handleDeleteSermon}
            onBack={() => setRoute({ name: 'library' })}
          />
        ) : route.name === 'paywall' ? (
          <PaywallScreen
            userEmail={userEmail}
            quota={quota}
            remoteConfig={remoteConfig}
            onQuotaUpdate={setQuota}
            onPurchaseSuccess={() => setRoute({ name: 'account' })}
            onOpenLegal={(doc) =>
              setRoute({ name: 'legal', doc, returnTo: 'paywall' })
            }
            onOpenSignIn={() => setRoute({ name: 'account' })}
            onBack={() => setRoute({ name: 'library' })}
          />
        ) : route.name === 'account' ? (
          <AccountScreen
            userEmail={userEmail}
            quota={quota}
            settings={settings}
            onRefreshQuota={refreshQuota}
            onQuotaUpdate={setQuota}
            onSaveSettings={handleSaveSettings}
            onSignedOut={handleSignedOut}
            onOpenPaywall={() => setRoute({ name: 'paywall' })}
            onOpenLegal={(doc) =>
              setRoute({ name: 'legal', doc, returnTo: 'account' })
            }
            onBack={() => setRoute({ name: 'library' })}
          />
        ) : route.name === 'legal' ? (
          <LegalScreen
            docType={route.doc}
            onBack={() =>
              setRoute(
                route.returnTo === 'paywall'
                  ? { name: 'paywall' }
                  : route.returnTo === 'account'
                  ? { name: 'account' }
                  : { name: 'settings' }
              )
            }
          />
        ) : route.name === 'settings' ? (
          <SettingsScreen
            settings={settings}
            onSave={handleSaveSettings}
            onOpenLegal={(doc) =>
              setRoute({ name: 'legal', doc, returnTo: 'settings' })
            }
            onBack={() => setRoute({ name: 'library' })}
          />
        ) : (
          <LibraryScreen
            sermons={sermons}
            userEmail={userEmail}
            quota={quota}
            onSelectSermon={(s) => setRoute({ name: 'detail', sermonId: s.id })}
            onStartRecord={() => setRoute({ name: 'record' })}
            onOpenPaywall={() => setRoute({ name: 'paywall' })}
            onOpenAccount={() => setRoute({ name: 'account' })}
            onOpenSettings={() => setRoute({ name: 'settings' })}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
});
