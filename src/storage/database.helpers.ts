import { formatLanguageProfileLabel } from '../constants/languages';
import {
  OrganizationFacets,
  SermonFilter,
  SermonNote,
} from '../types/sermon';

export function createId(prefix = 'sermon'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function filterSermonsInMemory(
  items: SermonNote[],
  filter?: Partial<SermonFilter>
): SermonNote[] {
  if (!filter) return items;
  const query = filter.query?.trim().toLowerCase() ?? '';

  return items.filter((item) => {
    if (filter.church && item.church.toLowerCase() !== filter.church.toLowerCase()) {
      return false;
    }
    if (
      filter.preacher &&
      item.preacher.toLowerCase() !== filter.preacher.toLowerCase()
    ) {
      return false;
    }
    if (filter.series && item.series.toLowerCase() !== filter.series.toLowerCase()) {
      return false;
    }
    if (filter.language) {
      const target = filter.language.toLowerCase();
      const label = formatLanguageProfileLabel(item.languageProfile).toLowerCase();
      const matchesDetected = item.detectedLanguages.some(
        (l) => l.toLowerCase() === target
      );
      const matchesProfile = label.includes(target);
      if (!matchesDetected && !matchesProfile) {
        return false;
      }
    }
    if (!query) return true;

    const searchable = [
      item.title,
      item.church,
      item.preacher,
      item.series,
      item.summary,
      item.cleanedTranscript,
      item.rawTranscript,
      item.personalNotes,
      item.keyTakeaways.join(' '),
      item.actionPoints.join(' '),
      item.prayerPoints.join(' '),
      item.scriptures.map((s) => `${s.reference} ${s.context}`).join(' '),
      item.detectedLanguages.join(' '),
      formatLanguageProfileLabel(item.languageProfile),
    ]
      .join(' ')
      .toLowerCase();

    return searchable.includes(query);
  });
}

export function extractOrganizationFacets(sermons: SermonNote[]): OrganizationFacets {
  const churches = new Set<string>();
  const preachers = new Set<string>();
  const seriesList = new Set<string>();
  const languages = new Set<string>();

  for (const s of sermons) {
    if (s.church.trim()) churches.add(s.church.trim());
    if (s.preacher.trim()) preachers.add(s.preacher.trim());
    if (s.series.trim()) seriesList.add(s.series.trim());
    if (s.detectedLanguages.length > 0) {
      for (const lang of s.detectedLanguages) {
        if (lang.trim()) languages.add(lang.trim());
      }
    } else {
      languages.add(formatLanguageProfileLabel(s.languageProfile));
    }
  }

  return {
    churches: Array.from(churches).sort((a, b) => a.localeCompare(b)),
    preachers: Array.from(preachers).sort((a, b) => a.localeCompare(b)),
    seriesList: Array.from(seriesList).sort((a, b) => a.localeCompare(b)),
    languages: Array.from(languages).sort((a, b) => a.localeCompare(b)),
  };
}
