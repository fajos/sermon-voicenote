import { SermonFilter, SermonNote } from '../types/sermon';
import {
  createId,
  extractOrganizationFacets,
  filterSermonsInMemory,
  safeJsonParse,
} from './database.helpers';

export { createId, extractOrganizationFacets, filterSermonsInMemory };

const WEB_STORAGE_KEY = 'sermon_voicenote_sermons_v1';

function readWebSermons(): SermonNote[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  const items = safeJsonParse<SermonNote[]>(
    window.localStorage.getItem(WEB_STORAGE_KEY),
    []
  );
  const cleaned = items.filter((s) => s.id !== 'sample_sermon_welcome');
  if (cleaned.length !== items.length) {
    window.localStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(cleaned));
  }
  return cleaned;
}

function writeWebSermons(items: SermonNote[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(items));
}

export async function listSermons(filter?: Partial<SermonFilter>): Promise<SermonNote[]> {
  const items = readWebSermons().sort((a, b) =>
    `${b.sermonDate}_${b.createdAt}`.localeCompare(`${a.sermonDate}_${a.createdAt}`)
  );
  return filterSermonsInMemory(items, filter);
}

export async function getSermonById(id: string): Promise<SermonNote | null> {
  return readWebSermons().find((s) => s.id === id) ?? null;
}

export async function saveSermon(sermon: SermonNote): Promise<SermonNote> {
  const updated: SermonNote = {
    ...sermon,
    updatedAt: new Date().toISOString(),
  };
  const items = readWebSermons();
  const index = items.findIndex((s) => s.id === updated.id);
  if (index >= 0) {
    items[index] = updated;
  } else {
    items.unshift(updated);
  }
  writeWebSermons(items);
  return updated;
}

export async function deleteSermon(id: string): Promise<void> {
  const items = readWebSermons().filter((s) => s.id !== id);
  writeWebSermons(items);
}
