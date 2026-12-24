import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AMP, BOX } from '../lib/ampPath';
import { palette } from '../theme/tokens';


/** Plan & Figure's mark: the "&" calculator key, lime with a black edge and offset shadow. */
export function AmpKey({ size, shadow = true, ink = palette.ink, fill = palette.lime }: { size: number; shadow?: boolean; /** Ledger's header draws it in one color */ ink?: string; fill?: string }) {
  const edge = Math.max(2, size * 0.035);
  const glyph = size * 0.62;
  return (
    <View
      aria-hidden
      style={{
        width: size, height: size, borderRadius: size * 0.24, borderWidth: edge, borderColor: fill === palette.lime ? ink : fill,
        backgroundColor: fill, alignItems: 'center', justifyContent: 'center',
        boxShadow: shadow ? `${size * 0.06}px ${size * 0.06}px 0px ${palette.ink}` : undefined,
      }}
    >
      <Svg width={glyph * (BOX.w / BOX.h)} height={glyph} viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`}>
        <Path d={AMP} fill={ink} />
      </Svg>
    </View>
  );
}
