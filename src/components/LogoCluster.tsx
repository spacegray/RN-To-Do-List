import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { AMP, BOX } from '../lib/ampPath';
import { palette } from '../theme/tokens';

const INK = palette.ink;
const PAPER = '#FFFDF6';
const OAT = '#E4D9C6';
const KEY = 98; // one key, in the drawing's own units
const PITCH = 108;
const W = PITCH * 2 + 110;
const H = 110;
const GLYPH = 62;

/** Three keys in a row: a page, the "&" in the middle, and a calculator. `size` is their height. */
export function LogoCluster({ size, edge = INK }: { size: number; /** outline of the black calculator key, for dark pages */ edge?: string }) {
  const k = GLYPH / BOX.h;
  const mid = 3 + KEY / 2;
  return (
    <Svg width={size * (W / H)} height={size} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      {/* a page with one thing ticked off, and more to do */}
      <Rect x={3} y={3} width={KEY} height={KEY} rx={24} fill={PAPER} stroke={INK} strokeWidth={4.5} />
      <Path d="M23 34l7 7 13-14" stroke={palette.violet} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M54 34H81M24 56H81M24 76H62" stroke={INK} strokeWidth={5.5} strokeLinecap="round" />
      <G x={PITCH}>
        <Rect x={3} y={3} width={KEY} height={KEY} rx={24} fill={palette.lime} stroke={INK} strokeWidth={4.5} />
        <Path d={AMP} fill={INK} transform={`translate(${mid} ${mid}) scale(${k}) translate(${-(BOX.x + BOX.w / 2)} ${-(BOX.y + BOX.h / 2)})`} />
      </G>
      <G x={PITCH * 2}>
        <Rect x={3} y={3} width={KEY} height={KEY} rx={24} fill={INK} stroke={edge} strokeWidth={4.5} />
        <Path d="M25 32H79" stroke={PAPER} strokeWidth={8} strokeLinecap="round" />
        {[56, 77].map((y, row) => [29, 52, 75].map((x, col) => (
          <Circle key={`${x}${y}`} cx={x} cy={y} r={6.5} fill={col < 2 ? OAT : row ? palette.coral : palette.blue} />
        )))}
      </G>
    </Svg>
  );
}
