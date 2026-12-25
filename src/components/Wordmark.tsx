import Svg, { Path } from 'react-native-svg';
import { CAP, WORDS } from '../lib/wordmarkPath';

type Word = keyof typeof WORDS;
/** How wide a word is when its capital letter is `cap` tall. */
export const wordWidth = (word: Word, cap: number) => (WORDS[word].w / CAP) * cap;
/** How tall its capital letter is when the word is `width` wide. */
export const wordCap = (word: Word, width: number) => (width / WORDS[word].w) * CAP;

/** One word of the logo. The box starts at the top of the capital and ends at the baseline; the i's dot and the g's tail hang outside it. */
export function Wordmark({ word, cap, color }: { word: Word; cap: number; color: string }) {
  const { w, top, bottom, d } = WORDS[word];
  const k = cap / CAP;
  return (
    <Svg width={w * k} height={(bottom - top) * k} viewBox={`0 ${top} ${w} ${bottom - top}`} style={{ marginTop: (top + CAP) * k, marginBottom: -bottom * k }} aria-hidden>
      <Path d={d} fill={color} />
    </Svg>
  );
}
