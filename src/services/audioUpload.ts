import { File } from 'expo-file-system';

/**
 * Native (iOS / Android): Expo SDK 58's WinterCG `fetch` expects a `Blob`
 * or `expo-file-system` `File` (which implements `Blob`) instead of the legacy
 * React Native `{ uri, name, type }` object.
 */
export async function appendAudioToFormData(
  formData: FormData,
  audioUri: string
): Promise<void> {
  const file = new File(audioUri);
  formData.append('file', file);
}
