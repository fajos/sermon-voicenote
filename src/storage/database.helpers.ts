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

export function buildStarterSermon(): SermonNote {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  return {
    id: 'sample_sermon_welcome',
    title: 'Walking in Covenant Peace (Àlàáfíà Olúwa)',
    church: 'Grace Chapel',
    preacher: 'Pastor Adeyemi',
    series: 'Foundations of Faith',
    sermonDate: today,
    createdAt: now,
    updatedAt: now,
    languageProfile: 'en+yo',
    detectedLanguages: ['English', 'Yorùbá'],
    audioUri: null,
    audioDurationSec: 0,
    rawTranscript:
      'Church, open your Bibles to Philippians 4:6-7. Ọlọ́run ò fẹ́ ká máa ṣàníyàn. Do not be anxious about anything, ṣùgbọ́n nínú ohun gbogbo, by prayer and petition with thanksgiving, present your requests to God. Àlàáfíà Ọlọ́run tó ju gbogbo òye lọ yóò ṣọ́ ọkàn yín. When storms rise, remember Isaiah 26:3 — He keeps in perfect peace those whose minds are steadfast.',
    cleanedTranscript:
      'Church, open your Bibles to Philippians 4:6–7. Ọlọ́run ò fẹ́ ká máa ṣàníyàn (God does not want us to live in anxiety). Do not be anxious about anything, ṣùgbọ́n nínú ohun gbogbo (but in everything), by prayer and petition with thanksgiving, present your requests to God.\n\nÀlàáfíà Ọlọ́run tó ju gbogbo òye lọ yóò ṣọ́ ọkàn yín (The peace of God which surpasses all understanding will guard your hearts). When storms rise, remember Isaiah 26:3 — He keeps in perfect peace those whose minds are steadfast in Him.',
    summary:
      'A bilingual teaching on replacing daily anxiety with thanksgiving and covenant peace. Drawing from Philippians 4 and Isaiah 26, the message emphasizes anchoring the mind on God so His peace stands guard over the heart.',
    keyTakeaways: [
      'Anxiety loses its grip when replaced with specific prayer and gratitude (ọpẹ́).',
      'God’s peace (àlàáfíà Ọlọ́run) is not the absence of storms, but a spiritual guard over your heart and mind.',
      'A steadfast focus on God’s Word produces enduring inner calm.',
    ],
    scriptures: [
      {
        reference: 'Philippians 4:6–7',
        context:
          'Trading anxiety for prayer, thanksgiving, and the guarding peace of God.',
        quote:
          'Do not be anxious about anything, but in every situation, by prayer and petition, with thanksgiving, present your requests to God.',
      },
      {
        reference: 'Isaiah 26:3',
        context: 'Keeping the mind steadfast on God to experience perfect peace.',
      },
    ],
    actionPoints: [
      'Write down three worries this week and turn each one into a prayer of thanksgiving.',
      'Memorize Philippians 4:6–7 in both English and Yorùbá.',
    ],
    prayerPoints: [
      'Olúwa, fi àlàáfíà rẹ tó ju gbogbo òye lọ ṣọ́ ọkàn mi àti ìdílé mi. (Lord, guard my heart and family with Your peace that surpasses understanding.)',
      'Lord, train my mind to stay steadfast on Your promises every morning.',
    ],
    personalNotes:
      'Sample multilingual note — tap Export to try WhatsApp, PDF, or Markdown sharing, or delete this note anytime.',
    status: 'ready',
  };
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
