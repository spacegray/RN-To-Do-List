import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { AMP, BOX } from '../lib/ampPath';
import { palette } from '../theme/tokens';

const INK = palette.ink;
const PAPER = '#FFFDF6';
const KEY = 98; // one key, in the drawing's own units
const PITCH = 108;
const W = PITCH * 2 + 110;
const H = 110;
const GLYPH = 62;

/** Three keys in a row: a notepad, the "&" in the middle, and a calculator. `size` is their height. */
export function LogoCluster({ size, edge = INK }: { size: number; /** outline of the black calculator key, for dark pages */ edge?: string }) {
  const k = GLYPH / BOX.h;
  const mid = 3 + KEY / 2;
  return (
    <Svg width={size * (W / H)} height={size} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      {[0, 1, 2].map((i) => <Rect key={i} x={PITCH * i + 9} y={9} width={KEY} height={KEY} rx={24} fill={INK} />)}
      <Rect x={3} y={3} width={KEY} height={KEY} rx={24} fill={PAPER} stroke={INK} strokeWidth={6} />
      <Path d="M8 48H96M8 65H96M8 82H96" stroke="#B9CDE8" strokeWidth={5} />
      <Path d="M29 7V97" stroke="#FF8FBB" strokeWidth={5} />
      <Circle cx={33} cy={26} r={6} fill={INK} />
      <Circle cx={54} cy={26} r={6} fill={INK} />
      <Circle cx={75} cy={26} r={6} fill={INK} />
      <G x={PITCH}>
        <Rect x={3} y={3} width={KEY} height={KEY} rx={24} fill={palette.lime} stroke={INK} strokeWidth={6} />
        <Path d={AMP} fill={INK} transform={`translate(${mid} ${mid}) scale(${k}) translate(${-(BOX.x + BOX.w / 2)} ${-(BOX.y + BOX.h / 2)})`} />
      </G>
      <G x={PITCH * 2}>
        <Rect x={3} y={3} width={KEY} height={KEY} rx={24} fill={INK} stroke={edge} strokeWidth={6} />
        <Rect x={20} y={20} width={64} height={18} rx={6} fill={PAPER} />
        {[47, 69].map((y, row) => [20, 43.5, 67].map((x, col) => (
          <Rect key={`${x}${y}`} x={x} y={y} width={17} height={15} rx={4.5} fill={col < 2 ? PAPER : row ? palette.coral : palette.pink} />
        )))}
      </G>
    </Svg>
  );
}
