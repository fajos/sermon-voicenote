import { Linking, Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatLanguageProfileLabel } from '../constants/languages';
import { SermonNote } from '../types/sermon';
import { formatDisplayDate, slugifyFilename } from '../utils/format';
import { saveAndShareMarkdownFile } from './markdownFile';

export function formatSermonMarkdown(sermon: SermonNote): string {
  const lines: string[] = [];
  const langs =
    sermon.detectedLanguages.length > 0
      ? sermon.detectedLanguages.join(', ')
      : formatLanguageProfileLabel(sermon.languageProfile);

  lines.push(`# ${sermon.title}`);
  lines.push('');

  const meta: string[] = [];
  if (sermon.sermonDate) meta.push(`- **Date:** ${formatDisplayDate(sermon.sermonDate)}`);
  if (sermon.preacher) meta.push(`- **Preacher:** ${sermon.preacher}`);
  if (sermon.church) meta.push(`- **Church:** ${sermon.church}`);
  if (sermon.series) meta.push(`- **Series:** ${sermon.series}`);
  meta.push(`- **Languages:** ${langs}`);
  lines.push(...meta, '');

  if (sermon.summary) {
    lines.push('## Summary', '', sermon.summary, '');
  }

  if (sermon.keyTakeaways.length > 0) {
    lines.push('## Key Takeaways', '');
    for (const item of sermon.keyTakeaways) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  if (sermon.scriptures.length > 0) {
    lines.push('## Scripture References', '');
    for (const sc of sermon.scriptures) {
      lines.push(`- **${sc.reference}**${sc.context ? ` — ${sc.context}` : ''}`);
      if (sc.quote) {
        lines.push(`  > "${sc.quote}"`);
      }
    }
    lines.push('');
  }

  if (sermon.actionPoints.length > 0) {
    lines.push('## Action Points', '');
    for (const item of sermon.actionPoints) {
      lines.push(`- [ ] ${item}`);
    }
    lines.push('');
  }

  if (sermon.prayerPoints.length > 0) {
    lines.push('## Prayer Points', '');
    for (const item of sermon.prayerPoints) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  if (sermon.personalNotes.trim()) {
    lines.push('## Personal Reflections', '', sermon.personalNotes.trim(), '');
  }

  const transcript = sermon.cleanedTranscript || sermon.rawTranscript;
  if (transcript.trim()) {
    lines.push('## Transcript', '', transcript.trim(), '');
  }

  return lines.join('\n').trim() + '\n';
}

export function formatSermonWhatsApp(sermon: SermonNote): string {
  const parts: string[] = [];
  parts.push(`*${sermon.title}*`);

  const metaBits = [
    sermon.preacher,
    sermon.church,
    sermon.sermonDate ? formatDisplayDate(sermon.sermonDate) : '',
  ].filter(Boolean);
  if (metaBits.length > 0) {
    parts.push(`_${metaBits.join(' • ')}_`);
  }
  if (sermon.series) {
    parts.push(`Series: ${sermon.series}`);
  }

  if (sermon.summary) {
    parts.push('', '*Summary*', sermon.summary);
  }

  if (sermon.keyTakeaways.length > 0) {
    parts.push('', '*Key Takeaways*');
    sermon.keyTakeaways.forEach((item) => parts.push(`• ${item}`));
  }

  if (sermon.scriptures.length > 0) {
    parts.push('', '*Scriptures*');
    sermon.scriptures.forEach((sc) => {
      parts.push(`• *${sc.reference}*${sc.context ? ` — ${sc.context}` : ''}`);
    });
  }

  if (sermon.actionPoints.length > 0) {
    parts.push('', '*Action Points*');
    sermon.actionPoints.forEach((item) => parts.push(`▪ ${item}`));
  }

  if (sermon.prayerPoints.length > 0) {
    parts.push('', '*Prayer Points*');
    sermon.prayerPoints.forEach((item) => parts.push(`🙏 ${item}`));
  }

  parts.push('', '_Shared from Sermon Voicenote_');
  return parts.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSermonHtml(sermon: SermonNote): string {
  const langs =
    sermon.detectedLanguages.length > 0
      ? sermon.detectedLanguages.join(', ')
      : formatLanguageProfileLabel(sermon.languageProfile);

  const metaItems = [
    sermon.sermonDate ? formatDisplayDate(sermon.sermonDate) : '',
    sermon.preacher,
    sermon.church,
    sermon.series ? `Series: ${sermon.series}` : '',
    langs,
  ].filter(Boolean);

  const renderList = (title: string, items: string[]) =>
    items.length === 0
      ? ''
      : `<section><h2>${escapeHtml(title)}</h2><ul>${items
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join('')}</ul></section>`;

  const scripturesHtml =
    sermon.scriptures.length === 0
      ? ''
      : `<section><h2>Scripture References</h2>${sermon.scriptures
          .map(
            (sc) => `
          <div class="scripture">
            <div class="ref">${escapeHtml(sc.reference)}</div>
            ${sc.context ? `<div class="ctx">${escapeHtml(sc.context)}</div>` : ''}
            ${sc.quote ? `<blockquote>"${escapeHtml(sc.quote)}"</blockquote>` : ''}
          </div>`
          )
          .join('')}</section>`;

  const transcript = sermon.cleanedTranscript || sermon.rawTranscript;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(sermon.title)}</title>
  <style>
    body {
      font-family: Georgia, "Times New Roman", serif;
      color: #1C1917;
      background: #FAF7F2;
      padding: 36px;
      line-height: 1.6;
      max-width: 780px;
      margin: 0 auto;
    }
    h1 { color: #7C2D12; margin-bottom: 6px; font-size: 28px; }
    .meta {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #57534E;
      font-size: 13px;
      margin-bottom: 24px;
      padding-bottom: 14px;
      border-bottom: 1px solid #E6DDD0;
    }
    h2 {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #9A3412;
      font-size: 14px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-top: 22px;
      margin-bottom: 8px;
    }
    ul { padding-left: 20px; margin-top: 4px; }
    li { margin-bottom: 6px; }
    .scripture {
      background: #FEF3C7;
      border-left: 3px solid #B45309;
      padding: 10px 14px;
      margin-bottom: 10px;
      border-radius: 6px;
    }
    .ref { font-weight: 700; color: #78350F; }
    .ctx { font-size: 14px; color: #44403C; margin-top: 2px; }
    blockquote { margin: 6px 0 0; font-style: italic; color: #57534E; }
    .transcript { white-space: pre-wrap; font-size: 14px; color: #292524; }
    footer {
      margin-top: 32px;
      padding-top: 12px;
      border-top: 1px solid #E6DDD0;
      font-size: 11px;
      color: #8A8178;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(sermon.title)}</h1>
  <div class="meta">${escapeHtml(metaItems.join(' • '))}</div>
  ${sermon.summary ? `<section><h2>Summary</h2><p>${escapeHtml(sermon.summary)}</p></section>` : ''}
  ${renderList('Key Takeaways', sermon.keyTakeaways)}
  ${scripturesHtml}
  ${renderList('Action Points', sermon.actionPoints)}
  ${renderList('Prayer Points', sermon.prayerPoints)}
  ${
    sermon.personalNotes.trim()
      ? `<section><h2>Personal Reflections</h2><p class="transcript">${escapeHtml(
          sermon.personalNotes.trim()
        )}</p></section>`
      : ''
  }
  ${
    transcript.trim()
      ? `<section><h2>Transcript</h2><div class="transcript">${escapeHtml(
          transcript.trim()
        )}</div></section>`
      : ''
  }
  <footer>Exported from Sermon Voicenote</footer>
</body>
</html>`;
}

export async function copySermonToClipboard(sermon: SermonNote): Promise<void> {
  await Clipboard.setStringAsync(formatSermonWhatsApp(sermon));
}

export async function shareSermonToWhatsApp(sermon: SermonNote): Promise<void> {
  const message = formatSermonWhatsApp(sermon);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    }
    return;
  }

  const canOpen = await Linking.canOpenURL(waUrl);
  if (canOpen) {
    await Linking.openURL(waUrl);
    return;
  }

  await Share.share({
    title: sermon.title,
    message,
  });
}

export async function exportSermonPdf(sermon: SermonNote): Promise<void> {
  const html = buildSermonHtml(sermon);

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Share ${sermon.title} (PDF)`,
      UTI: 'com.adobe.pdf',
    });
  }
}

export async function exportSermonMarkdown(sermon: SermonNote): Promise<void> {
  const markdown = formatSermonMarkdown(sermon);
  const filename = `${slugifyFilename(sermon.title)}.md`;
  await saveAndShareMarkdownFile(filename, markdown, sermon.title);
}
