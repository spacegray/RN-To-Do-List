import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { palette } from '../theme/tokens';

/** The "&" of Bricolage Grotesque ExtraBold as a shape (from scripts/glyph-path.mjs), so it draws before fonts load. */
const AMP = 'M557 14Q503 14 451.5 -10.5Q400 -35 353.5 -77.5Q307 -120 268.5 -172.5Q230 -225 200.5 -281.5Q171 -338 155.5 -392Q140 -446 140 -490Q140 -540 162 -582Q184 -624 230.5 -650Q277 -676 349 -676Q416 -676 461 -654Q506 -632 529 -596Q552 -560 552 -517Q552 -484 536.5 -455Q521 -426 485 -402.5Q449 -379 387 -362L379 -376Q390 -402 398 -429.5Q406 -457 406 -484Q406 -510 395 -531Q384 -552 353 -552Q334 -552 322.5 -543.5Q311 -535 306 -521Q301 -507 301 -489Q301 -464 312 -427Q323 -390 342 -348Q361 -306 386 -265.5Q411 -225 439.5 -191.5Q468 -158 498 -138Q528 -118 556 -118Q575 -118 586.5 -127Q598 -136 598 -152Q598 -169 584.5 -187Q571 -205 545 -221Q519 -237 480 -246L480 -364L709 -364L709 -251L533 -281L533 -261Q638 -242 685 -208Q732 -174 732 -116Q732 -74 712 -48Q692 -22 662.5 -9Q633 4 604.5 9Q576 14 557 14ZM190 15Q141 15 100.5 -2Q60 -19 36.5 -53Q13 -87 13 -137Q13 -188 35.5 -221Q58 -254 91 -272.5Q124 -291 158 -299.5Q192 -308 214 -310L216 -294Q188 -269 175.5 -240.5Q163 -212 163 -186Q163 -155 178.5 -133Q194 -111 219.5 -100Q245 -89 274 -89Q297 -89 317 -96.5Q337 -104 354 -118L368 -77L349 -77Q334 -47 311.5 -26.5Q289 -6 259 4.5Q229 15 190 15Z';
const BOX = { x: 13, y: -676, w: 719, h: 691 };

/** Plan & Figure's mark: the "&" calculator key, lime with a black edge and offset shadow. */
export function AmpKey({ size, shadow = true }: { size: number; shadow?: boolean }) {
  const edge = Math.max(2, size * 0.035);
  const glyph = size * 0.62;
  return (
    <View
      aria-hidden
      style={{
        width: size, height: size, borderRadius: size * 0.24, borderWidth: edge, borderColor: palette.ink,
        backgroundColor: palette.lime, alignItems: 'center', justifyContent: 'center',
        boxShadow: shadow ? `${size * 0.06}px ${size * 0.06}px 0px ${palette.ink}` : undefined,
      }}
    >
      <Svg width={glyph * (BOX.w / BOX.h)} height={glyph} viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`}>
        <Path d={AMP} fill={palette.ink} />
      </Svg>
    </View>
  );
}
