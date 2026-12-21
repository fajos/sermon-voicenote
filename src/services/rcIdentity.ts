import Purchases from 'react-native-purchases';

/**
 * Returns the device's RevenueCat anonymous ID (`$RCAnonymousID:...`) on iOS/Android
 * so unsigned-in buyers can immediately use purchased minutes without creating an account.
 */
export async function getAnonymousPurchaseUserId(): Promise<string | null> {
  try {
    const id = await Purchases.getAppUserID();
    if (typeof id === 'string' && id.startsWith('$RCAnonymousID:')) {
      return id;
    }
    return null;
  } catch {
    return null;
  }
}
