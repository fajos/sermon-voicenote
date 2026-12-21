import { loadWebAudioBlob, saveWebAudioBlob } from '../storage/webAudioStore';

const IDB_PREFIX = 'idb-audio://';

export async function persistRecordedAudioUri(uri: string): Promise<string> {
  if (!uri || uri.startsWith(IDB_PREFIX)) return uri;
  try {
    const res = await fetch(uri);
    const blob = await res.blob();
    const id = `chunk_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    await saveWebAudioBlob(id, blob);
    return `${IDB_PREFIX}${id}`;
  } catch {
    return uri;
  }
}

export async function resolveWebAudioBlob(uri: string): Promise<Blob> {
  if (uri.startsWith(IDB_PREFIX)) {
    const id = uri.slice(IDB_PREFIX.length);
    const blob = await loadWebAudioBlob(id);
    if (!blob) {
      throw new Error(
        'Saved browser audio was not found. Please record a new clip.'
      );
    }
    return blob;
  }

  try {
    const audioRes = await fetch(uri);
    return await audioRes.blob();
  } catch {
    throw new Error(
      'This temporary browser recording expired after the page was refreshed. Please record a new clip (new recordings are now saved permanently in browser storage).'
    );
  }
}
