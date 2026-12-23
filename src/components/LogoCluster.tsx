import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { AMP, BOX } from '../lib/ampPath';
import { palette } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

const INK = palette.ink;
const PAPER = '#FFFDF6';
const GLYPH = 62; // the "&" is 62% of its key, as in AmpKey

/**
 * The logo with the app's other two tools, for headers with room: the "&" key in front, a taller notepad behind it
 * sticking out on the left, and a shorter calculator tucked behind on the right. `size` is the "&" key's.
 */
export function LogoCluster({ size }: { size: number }) {
  const c = useTheme();
  const k = GLYPH / BOX.h;
  // black on a dark page would disappear, so there the calculator gets a light edge
  const calcEdge = c.mode === 'dark' ? '#F4F1EA' : INK;
  return (
    <Svg width={size * 1.92} height={size * 1.46} viewBox="0 0 192 146" aria-hidden>
      <G transform="rotate(-5 48 72)">
        <Rect x={8} y={8} width={84} height={126} rx={15} fill={PAPER} stroke={INK} strokeWidth={7} />
        <Path d="M12 46H88M12 64H88M12 82H88M12 100H88M12 118H88" stroke="#B9CDE8" strokeWidth={4.5} />
        <Path d="M27 12V130" stroke="#FF8FBB" strokeWidth={5} />
        <Circle cx={30} cy={27} r={5} fill={INK} />
        <Circle cx={50} cy={27} r={5} fill={INK} />
        <Circle cx={70} cy={27} r={5} fill={INK} />
      </G>
      <G transform="rotate(6 146 98)">
        <Rect x={106} y={58} width={76} height={78} rx={15} fill={INK} stroke={calcEdge} strokeWidth={6} />
        <Rect x={118} y={68} width={54} height={15} rx={5} fill={PAPER} />
        <Rect x={143} y={91} width={12} height={12} rx={4} fill={PAPER} />
        <Rect x={161} y={91} width={12} height={12} rx={4} fill={palette.pink} />
        <Rect x={143} y={110} width={12} height={12} rx={4} fill={PAPER} />
        <Rect x={161} y={110} width={12} height={12} rx={4} fill={palette.coral} />
      </G>
      <Rect x={42} y={42} width={98} height={98} rx={24} fill={INK} />
      <Rect x={36} y={36} width={98} height={98} rx={24} fill={palette.lime} stroke={INK} strokeWidth={6} />
      <Path d={AMP} fill={INK} transform={`translate(85 85) scale(${k}) translate(${-(BOX.x + BOX.w / 2)} ${-(BOX.y + BOX.h / 2)})`} />
    </Svg>
  );
}
