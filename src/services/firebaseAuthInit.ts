import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';

type ReactNativePersistenceFn = (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;

export function createPlatformAuth(app: FirebaseApp): FirebaseAuth.Auth {
  const getReactNativePersistence = (
    FirebaseAuth as unknown as {
      getReactNativePersistence?: ReactNativePersistenceFn;
    }
  ).getReactNativePersistence;

  try {
    if (getReactNativePersistence) {
      return FirebaseAuth.initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    }
    return FirebaseAuth.getAuth(app);
  } catch {
    // Already initialized (e.g. Fast Refresh)
    return FirebaseAuth.getAuth(app);
  }
}
