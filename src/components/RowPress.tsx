import { useState, type Ref } from 'react';
import { Pressable, StyleSheet, type HostInstance, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { eased, hoverFor, plainHover } from './hover';

type Props = Omit<PressableProps, 'style'> & { ref?: Ref<HostInstance>; style?: StyleProp<ViewStyle>; /** a line of words: the fill reaches a little past them */ line?: boolean };

/** A pressable row or chip that fills with color under the mouse, or while it's pressed. */
export function RowPress({ style, line = false, onHoverIn, onHoverOut, ...rest }: Props) {
  const c = useTheme();
  const [over, setOver] = useState(false);
  const flat = StyleSheet.flatten(style) as ViewStyle | undefined;
  return (
    <Pressable
      {...rest}
      onHoverIn={(e) => { setOver(true); onHoverIn?.(e); }}
      onHoverOut={(e) => { setOver(false); onHoverOut?.(e); }}
      style={({ pressed }) => [eased, flat, line && lineStyle, (over || pressed) && { backgroundColor: hoverFor(c, flat) ?? plainHover(c) }]}
    />
  );
}
const lineStyle: ViewStyle = { marginHorizontal: -6, paddingHorizontal: 6, borderRadius: 8 };
