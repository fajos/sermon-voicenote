import * as SQLite from 'expo-sqlite';
import {
  LanguageProfileId,
  ScriptureReference,
  SermonFilter,
  SermonNote,
  TranscriptionStatus,
} from '../types/sermon';
import {
  buildStarterSermon,
  createId,
  extractOrganizationFacets,
  filterSermonsInMemory,
  safeJsonParse,
} from './database.helpers';

export { createId, extractOrganizationFacets, filterSermonsInMemory };

interface SermonRow {
  id: string;
  title: string;
  church: string;
  preacher: string;
  series: string;
  sermon_date: string;
  created_at: string;
  updated_at: string;
  language_profile: string;
  detected_languages: string;
  audio_uri: string | null;
  audio_chunks: string | null;
  audio_duration_sec: number;
  raw_transcript: string;
  cleaned_transcript: string;
  summary: string;
  key_takeaways: string;
  scriptures: string;
  action_points: string;
  prayer_points: string;
  personal_notes: string;
  status: string;
  error_message: string | null;
}

function rowToSermon(row: SermonRow): SermonNote {
  return {
    id: row.id,
    title: row.title,
    church: row.church,
    preacher: row.preacher,
    series: row.series,
    sermonDate: row.sermon_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    languageProfile: (row.language_profile as LanguageProfileId) || 'en-yo',
    detectedLanguages: safeJsonParse<string[]>(row.detected_languages, []),
    audioUri: row.audio_uri,
    audioChunks: safeJsonParse<string[]>(row.audio_chunks, row.audio_uri ? [row.audio_uri] : []),
    audioDurationSec: row.audio_duration_sec ?? 0,
    rawTranscript: row.raw_transcript ?? '',
    cleanedTranscript: row.cleaned_transcript ?? '',
    summary: row.summary ?? '',
    keyTakeaways: safeJsonParse<string[]>(row.key_takeaways, []),
    scriptures: safeJsonParse<ScriptureReference[]>(row.scriptures, []),
    actionPoints: safeJsonParse<string[]>(row.action_points, []),
    prayerPoints: safeJsonParse<string[]>(row.prayer_points, []),
    personalNotes: row.personal_notes ?? '',
    status: (row.status as TranscriptionStatus) || 'ready',
    errorMessage: row.error_message ?? undefined,
  };
}

let sqliteDbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getSqliteDb(): Promise<SQLite.SQLiteDatabase> {
  if (!sqliteDbPromise) {
    sqliteDbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('sermon_voicenote.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS sermons (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          church TEXT NOT NULL DEFAULT '',
          preacher TEXT NOT NULL DEFAULT '',
          series TEXT NOT NULL DEFAULT '',
          sermon_date TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          language_profile TEXT NOT NULL DEFAULT 'en-yo',
          detected_languages TEXT NOT NULL DEFAULT '[]',
          audio_uri TEXT,
          audio_chunks TEXT NOT NULL DEFAULT '[]',
          audio_duration_sec INTEGER NOT NULL DEFAULT 0,
          raw_transcript TEXT NOT NULL DEFAULT '',
          cleaned_transcript TEXT NOT NULL DEFAULT '',
          summary TEXT NOT NULL DEFAULT '',
          key_takeaways TEXT NOT NULL DEFAULT '[]',
          scriptures TEXT NOT NULL DEFAULT '[]',
          action_points TEXT NOT NULL DEFAULT '[]',
          prayer_points TEXT NOT NULL DEFAULT '[]',
          personal_notes TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'ready',
          error_message TEXT
        );
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sermons_date ON sermons(sermon_date DESC);
        CREATE INDEX IF NOT EXISTS idx_sermons_church ON sermons(church);
        CREATE INDEX IF NOT EXISTS idx_sermons_preacher ON sermons(preacher);
        CREATE INDEX IF NOT EXISTS idx_sermons_series ON sermons(series);
      `);

      // Safe migration for existing SQLite databases created before audio_chunks existed
      try {
        await db.execAsync(
          "ALTER TABLE sermons ADD COLUMN audio_chunks TEXT NOT NULL DEFAULT '[]';"
        );
      } catch {
        // Column already exists
      }

      const seeded = await db.getFirstAsync<{ value: string }>(
        'SELECT value FROM meta WHERE key = ?',
        ['seeded_v1']
      );
      if (!seeded) {
        await upsertSermonNative(db, buildStarterSermon());
        await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [
          'seeded_v1',
          'true',
        ]);
      }
      return db;
    })();
  }
  return sqliteDbPromise;
}

async function upsertSermonNative(
  db: SQLite.SQLiteDatabase,
  sermon: SermonNote
): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO sermons (
      id, title, church, preacher, series, sermon_date, created_at, updated_at,
      language_profile, detected_languages, audio_uri, audio_chunks, audio_duration_sec,
      raw_transcript, cleaned_transcript, summary, key_takeaways, scriptures,
      action_points, prayer_points, personal_notes, status, error_message
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sermon.id,
      sermon.title,
      sermon.church,
      sermon.preacher,
      sermon.series,
      sermon.sermonDate,
      sermon.createdAt,
      sermon.updatedAt,
      sermon.languageProfile,
      JSON.stringify(sermon.detectedLanguages),
      sermon.audioUri,
      JSON.stringify(
        sermon.audioChunks && sermon.audioChunks.length > 0
          ? sermon.audioChunks
          : sermon.audioUri
          ? [sermon.audioUri]
          : []
      ),
      Math.round(sermon.audioDurationSec || 0),
      sermon.rawTranscript,
      sermon.cleanedTranscript,
      sermon.summary,
      JSON.stringify(sermon.keyTakeaways),
      JSON.stringify(sermon.scriptures),
      JSON.stringify(sermon.actionPoints),
      JSON.stringify(sermon.prayerPoints),
      sermon.personalNotes,
      sermon.status,
      sermon.errorMessage ?? null,
    ]
  );
}

export async function listSermons(filter?: Partial<SermonFilter>): Promise<SermonNote[]> {
  const db = await getSqliteDb();
  const rows = await db.getAllAsync<SermonRow>(
    'SELECT * FROM sermons ORDER BY sermon_date DESC, created_at DESC'
  );
  return filterSermonsInMemory(rows.map(rowToSermon), filter);
}

export async function getSermonById(id: string): Promise<SermonNote | null> {
  const db = await getSqliteDb();
  const row = await db.getFirstAsync<SermonRow>('SELECT * FROM sermons WHERE id = ?', [
    id,
  ]);
  return row ? rowToSermon(row) : null;
}

export async function saveSermon(sermon: SermonNote): Promise<SermonNote> {
  const updated: SermonNote = {
    ...sermon,
    updatedAt: new Date().toISOString(),
  };
  const db = await getSqliteDb();
  await upsertSermonNative(db, updated);
  return updated;
}

export async function deleteSermon(id: string): Promise<void> {
  const db = await getSqliteDb();
  await db.runAsync('DELETE FROM sermons WHERE id = ?', [id]);
}
