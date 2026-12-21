import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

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

export async function shareQuoteCardImage(
  params: ShareQuoteCardParams
): Promise<string> {
  const { cardRef } = params;
  if (!cardRef.current) {
    throw new Error('Quote card preview is not ready yet. Please try again.');
  }

  const uri = await captureRef(cardRef as Parameters<typeof captureRef>[0], {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
    width: 1080,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: 'Share Sermon Quote Card',
    });
    return 'Quote card PNG ready to share!';
  }

  return 'Quote card image saved!';
}
