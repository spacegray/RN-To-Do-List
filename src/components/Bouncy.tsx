import { forwardRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, type HostInstance, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { motion } from '../theme/tokens';
import { hardShadow } from '../theme/styles';
import { isLedger } from '../theme/look';
import { useTheme } from '../theme/useTheme';
import { eased, hoverFor } from './hover';

const APressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  haptic?: boolean;
  scaleTo?: number;
  /** keeps its own colors under the mouse */
  still?: boolean;
};

// react-native-web only treats Space as a press for role="button"; checkboxes, radios and tabs expect it too
const SPACE_ROLES = new Set(['checkbox', 'radio', 'tab', 'switch', 'menuitemcheckbox', 'menuitemradio']);

/** Pressable that fills with color and lifts under the mouse, springs down on press and bounces back, with optional haptics. */
export const Bouncy = forwardRef<HostInstance, Props>(function Bouncy({ style, children, haptic = true, scaleTo = 0.94, still = false, onHoverIn, onHoverOut, onPressIn, onPressOut, onPress, onKeyDown, ...rest }, ref) {
  const scale = useSharedValue(1);
  const role = (rest as { role?: string }).role ?? rest.accessibilityRole;
  const c = useTheme();
  const calm = useReducedMotion();
  const [over, setOver] = useState(false);
  const [tapped, setTapped] = useState(false);
  const lift = useSharedValue(0);
  const flat = StyleSheet.flatten(style) as ViewStyle | undefined;
  const off = still || !!rest.disabled || !!(rest as { 'aria-disabled'?: boolean })['aria-disabled'];
  const fill = off ? null : hoverFor(c, flat);
  const lit = fill && (over || tapped) ? { backgroundColor: fill } : null;
  // Playful buttons with an outline also rise off the page on a hard shadow
  const rises = !!fill && !!flat?.borderWidth && !isLedger() && !calm;
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: -lift.value }, { translateY: -lift.value }, { scale: scale.value }] }));
  return (
    <APressable
      ref={ref}
      {...rest}
      onPressIn={(e) => { scale.value = withSpring(scaleTo, motion.spring); if (fill) setTapped(true); onPressIn?.(e); }}
      onPressOut={(e) => { scale.value = withSpring(1, calm ? motion.spring : { damping: 9, stiffness: 280, mass: 0.7 }); setTimeout(() => setTapped(false), 140); onPressOut?.(e); }}
      onHoverIn={(e) => { setOver(true); if (rises) lift.value = withSpring(2, motion.spring); onHoverIn?.(e); }}
      onHoverOut={(e) => { setOver(false); lift.value = withSpring(0, motion.spring); onHoverOut?.(e); }}
      onPress={(e) => {
        if (haptic && process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        const k = e.nativeEvent as unknown as KeyboardEvent;
        if (process.env.EXPO_OS === 'web' && role && SPACE_ROLES.has(role) && (k.key === ' ' || k.key === 'Spacebar') && k.target === (e as unknown as { currentTarget: unknown }).currentTarget) {
          k.preventDefault(); // don't scroll the page
          onPress?.(e as never);
        }
      }}
      style={[fill ? eased : null, style, lit, over && rises ? { boxShadow: hardShadow(3, c.edge) } : null, anim]}
    >
      {children}
    </APressable>
  );
});
