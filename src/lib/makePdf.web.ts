import { Asset } from 'expo-asset';
import { BricolageGrotesque_500Medium } from '@expo-google-fonts/bricolage-grotesque/500Medium';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { listSwatch, noteInk } from '../theme/tokens';
import type { ExportDoc } from './exportDocs';

export const canPdf = true;

const bytes = async (font: number) => {
  const r = await fetch(Asset.fromModule(font).uri);
  if (!r.ok) throw new Error('font');
  return new Uint8Array(await r.arrayBuffer());
};

/** The PDF maker is its own download, fetched the first time someone asks for a PDF. */
export async function makePdf(doc: ExportDoc): Promise<{ data: Uint8Array; skipped: boolean }> {
  const [{ toPdf }, regular, bold, mono] = await Promise.all([
    import('./exportPdf'), bytes(BricolageGrotesque_500Medium), bytes(BricolageGrotesque_700Bold), bytes(JetBrainsMono_400Regular),
  ]);
  return toPdf(doc, { regular, bold, mono }, {
    swatch: (color) => listSwatch(color, 'light').fill, ...noteInk.light, // paper is always light
    letter: /-(US|CA|MX)$/i.test(navigator.language),
  });
}
