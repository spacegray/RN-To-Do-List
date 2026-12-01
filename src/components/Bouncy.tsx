import { forwardRef, type ReactNode } from 'react';
import { Pressable, type HostInstance, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { motion } from '../theme/tokens';

const APressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  haptic?: boolean;
  scaleTo?: number;
};

/** Pressable that springs down on press and back on release, with optional haptics. */
// react-native-web only treats Space as a press for role="button"; checkboxes, radios and tabs expect it too
const SPACE_ROLES = new Set(['checkbox', 'radio', 'tab', 'switch', 'menuitemcheckbox', 'menuitemradio']);

export const Bouncy = forwardRef<HostInstance, Props>(function Bouncy({ style, children, haptic = true, scaleTo = 0.94, onPressIn, onPressOut, onPress, onKeyDown, ...rest }, ref) {
  const scale = useSharedValue(1);
  const role = (rest as { role?: string }).role ?? rest.accessibilityRole;
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <APressable
      ref={ref}
      {...rest}
      onPressIn={(e) => { scale.value = withSpring(scaleTo, motion.spring); onPressIn?.(e); }}
      onPressOut={(e) => { scale.value = withSpring(1, motion.spring); onPressOut?.(e); }}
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
      style={[style, anim]}
    >
      {children}
    </APressable>
  );
});
