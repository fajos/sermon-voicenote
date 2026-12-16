import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { RecordScreen } from './src/screens/RecordScreen';
import { SermonDetailScreen } from './src/screens/SermonDetailScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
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
  | { name: 'settings' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [sermons, setSermons] = useState<SermonNote[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [route, setRoute] = useState<Route>({ name: 'library' });

  const refreshSermons = useCallback(async () => {
    const items = await listSermons();
    setSermons(items);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [loadedSettings, loadedSermons] = await Promise.all([
          loadSettings(),
          listSermons(),
        ]);
        if (mounted) {
          setSettings(loadedSettings);
          setSermons(loadedSermons);
        }
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSaveSettings = async (next: AppSettings) => {
    await saveSettings(next);
    setSettings(next);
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
            onSelectSermon={(s) => setRoute({ name: 'detail', sermonId: s.id })}
            onStartRecord={() => setRoute({ name: 'record' })}
            onOpenSettings={() => setRoute({ name: 'settings' })}
          />
        ) : route.name === 'record' ? (
          <RecordScreen
            settings={settings}
            onCreated={handleCreatedSermon}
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
        ) : route.name === 'settings' ? (
          <SettingsScreen
            settings={settings}
            onSave={handleSaveSettings}
            onBack={() => setRoute({ name: 'library' })}
          />
        ) : (
          <LibraryScreen
            sermons={sermons}
            onSelectSermon={(s) => setRoute({ name: 'detail', sermonId: s.id })}
            onStartRecord={() => setRoute({ name: 'record' })}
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
