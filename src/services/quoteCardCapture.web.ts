import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

export interface QuoteCardThemeColors {
  id: string;
  label: string;
  bg: string;
  accent: string;
  text: string;
  subtext: string;
  border: string;
}

export interface ShareQuoteCardParams {
  cardRef: RefObject<ComponentRef<typeof View> | null>;
  quote: string;
  sublabel: string;
  attribution: string;
  theme: QuoteCardThemeColors;
  filename: string;
}

export const QUOTE_CARD_BRANDING = 'Made with Sermon Voicenote';

function renderQuoteCardCanvas(params: ShareQuoteCardParams): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas.');
  }

  const { quote, sublabel, attribution, theme } = params;

  // Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer frame border
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, canvas.width - 112, canvas.height - 112);

  // Top label
  ctx.fillStyle = theme.accent;
  ctx.font =
    '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('SERMON QUOTE', 112, 150);

  // Wrapped quote text
  ctx.fillStyle = theme.text;
  ctx.font = '50px Georgia, "Times New Roman", serif';
  const maxWidth = canvas.width - 224;
  const words = `“${quote}”`.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineHeight = 72;
  const startY = Math.max(
    260,
    (canvas.height - lines.length * lineHeight) / 2 - 40
  );
  lines.slice(0, 11).forEach((l, idx) => {
    ctx.fillText(l, 112, startY + idx * lineHeight);
  });

  // Sublabel & Attribution
  let metaY = Math.min(
    1110,
    startY + Math.min(lines.length, 11) * lineHeight + 56
  );
  if (sublabel) {
    ctx.fillStyle = theme.accent;
    ctx.font =
      '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(sublabel.slice(0, 56), 112, metaY);
    metaY += 44;
  }
  if (attribution) {
    ctx.fillStyle = theme.subtext;
    ctx.font =
      '500 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(attribution.slice(0, 62), 112, metaY);
  }

  // Footer divider & branding
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(112, 1205);
  ctx.lineTo(canvas.width - 112, 1205);
  ctx.stroke();

  ctx.fillStyle = theme.subtext;
  ctx.font =
    '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(QUOTE_CARD_BRANDING, 112, 1252);

  return canvas;
}

export async function shareQuoteCardImage(
  params: ShareQuoteCardParams
): Promise<string> {
  const canvas = renderQuoteCardCanvas(params);
  const fileName = `${params.filename || 'sermon'}-quote.png`;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );

  // Use native Web Share API with PNG file on mobile browsers when available
  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], fileName, { type: 'image/png' });
    const navAny = navigator as Navigator & {
      canShare?: (data: { files?: File[] }) => boolean;
    };
    if (!navAny.canShare || navAny.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Sermon Quote Card',
        });
        return 'Quote card PNG shared!';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return '';
        }
        // Fall through to direct download
      }
    }
  }

  const link = document.createElement('a');
  link.download = fileName;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return 'Downloaded HD Quote Card PNG!';
}
