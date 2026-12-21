import * as DocumentPicker from 'expo-document-picker';
import { saveWebAudioBlob } from '../storage/webAudioStore';

const MAX_DIRECT_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (safely under Vercel's 4.5 MB limit)
const TARGET_SAMPLE_RATE = 16000; // 16 kHz mono 16-bit PCM = 32 KB/s -> 120s = 3.84 MB
const WAV_CHUNK_SECONDS = 115; // ~3.68 MB per chunk

export interface ImportedAudioResult {
  uri: string;
  chunks: string[];
  name: string;
  sizeBytes: number;
  durationSec: number;
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function mixDownAndResample(audioBuffer: AudioBuffer, targetRate: number): Float32Array {
  const numChannels = audioBuffer.numberOfChannels;
  const srcLen = audioBuffer.length;
  const mono = new Float32Array(srcLen);

  for (let ch = 0; ch < numChannels; ch += 1) {
    const channelData = audioBuffer.getChannelData(ch);
    for (let i = 0; i < srcLen; i += 1) {
      mono[i] += channelData[i] / numChannels;
    }
  }

  if (audioBuffer.sampleRate === targetRate) {
    return mono;
  }

  const ratio = audioBuffer.sampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(srcLen / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(srcLen - 1, low + 1);
    const frac = srcIdx - low;
    out[i] = mono[low] * (1 - frac) + mono[high] * frac;
  }
  return out;
}

async function storeBlobInIdb(blob: Blob): Promise<string> {
  const id = `import_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  await saveWebAudioBlob(id, blob);
  return `idb-audio://${id}`;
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
  const name = asset.name || 'imported-sermon.mp3';

  onStatus?.('Reading audio file...');
  const blob: Blob = asset.file
    ? asset.file
    : await (await fetch(asset.uri)).blob();
  const sizeBytes = blob.size;

  if (sizeBytes === 0) {
    throw new Error('The selected audio file is empty (0 bytes).');
  }

  // Small files (<= 4 MB): store directly in IndexedDB without re-encoding
  if (sizeBytes <= MAX_DIRECT_UPLOAD_BYTES) {
    const idbUri = await storeBlobInIdb(blob);
    return {
      uri: idbUri,
      chunks: [idbUri],
      name,
      sizeBytes,
      durationSec: 0,
    };
  }

  // Large files (> 4 MB, e.g. 60-90 min sermons): decode & slice into ~2-min 16kHz mono WAV chunks
  onStatus?.('Preparing long audio into uploadable segments...');
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const arrayBuf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    const durationSec = Math.round(decoded.duration);
    const mono16k = mixDownAndResample(decoded, TARGET_SAMPLE_RATE);

    const samplesPerChunk = WAV_CHUNK_SECONDS * TARGET_SAMPLE_RATE;
    const chunks: string[] = [];

    for (let start = 0; start < mono16k.length; start += samplesPerChunk) {
      const slice = mono16k.subarray(
        start,
        Math.min(start + samplesPerChunk, mono16k.length)
      );
      const wavBlob = encodeMonoWav(slice, TARGET_SAMPLE_RATE);
      const chunkUri = await storeBlobInIdb(wavBlob);
      chunks.push(chunkUri);
    }

    return {
      uri: chunks[0],
      chunks,
      name,
      sizeBytes,
      durationSec,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}
