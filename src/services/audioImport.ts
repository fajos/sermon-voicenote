import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';

const MAX_DIRECT_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (safely under Vercel's 4.5 MB limit)
const MP3_CHUNK_BYTES = 3.5 * 1024 * 1024; // 3.5 MB per MP3 segment

export interface ImportedAudioResult {
  uri: string;
  chunks: string[];
  name: string;
  sizeBytes: number;
  durationSec: number;
}

export async function pickAndPrepareAudioFile(
  onStatus?: (msg: string) => void
): Promise<ImportedAudioResult | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['audio/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return null;
  }

  const asset = picked.assets[0];
  const name = asset.name || 'imported-sermon.m4a';
  const file = new File(asset.uri);
  const sizeBytes = asset.size ?? (file.exists ? file.size : 0);

  if (sizeBytes <= MAX_DIRECT_UPLOAD_BYTES || sizeBytes === 0) {
    return {
      uri: asset.uri,
      chunks: [asset.uri],
      name,
      sizeBytes,
      durationSec: 0,
    };
  }

  // MP3 is frame-streamable, so byte-slicing into 3.5 MB chunks works cleanly for 60+ min MP3 sermons
  if (/\.mp3$/i.test(name) || (asset.mimeType || '').includes('mpeg')) {
    onStatus?.('Splitting large MP3 into uploadable parts...');
    const allBytes = await file.bytes();
    const chunks: string[] = [];
    const stamp = Date.now();

    for (let offset = 0, idx = 0; offset < allBytes.length; offset += MP3_CHUNK_BYTES, idx += 1) {
      const slice = allBytes.subarray(offset, Math.min(offset + MP3_CHUNK_BYTES, allBytes.length));
      const chunkFile = new File(Paths.cache, `import_${stamp}_part${idx}.mp3`);
      if (chunkFile.exists) chunkFile.delete();
      chunkFile.create();
      chunkFile.write(slice);
      chunks.push(chunkFile.uri);
    }

    return {
      uri: asset.uri,
      chunks,
      name,
      sizeBytes,
      durationSec: 0,
    };
  }

  throw new Error(
    `This file is ${(sizeBytes / (1024 * 1024)).toFixed(1)} MB. On mobile, files over 4 MB must be MP3 format (or import M4A/WAV files via the web app, which automatically splits any audio format).`
  );
}
