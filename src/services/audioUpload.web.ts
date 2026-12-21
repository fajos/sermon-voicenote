import { resolveWebAudioBlob } from './audioPersist.web';

export async function appendAudioToFormData(
  formData: FormData,
  audioUri: string
): Promise<void> {
  const blob = await resolveWebAudioBlob(audioUri);
  const mime = blob.type || 'audio/webm';
  const ext =
    mime.includes('mp4') || mime.includes('m4a')
      ? 'm4a'
      : mime.includes('wav')
      ? 'wav'
      : mime.includes('mpeg')
      ? 'mp3'
      : 'webm';
  formData.append('file', blob, `sermon.${ext}`);
}
