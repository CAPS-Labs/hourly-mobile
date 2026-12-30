import React, { ReactNode, useEffect, useRef } from "react";
import { StyleProp, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

type Props = {
  /** The row's place in the list, used for the stagger delay. */
  index?: number;
  /** Change this to replay the entrance, for example when a filter changes. */
  resetKey?: string | number;
  /** How far the row rises in pixels. */
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

const STAGGER_MS = 35;
const MAX_STEPS = 8;
const DURATION_MS = 280;

/**
 * Fades and slides its child in a little on mount, and again when resetKey
 * changes. It does not replay on plain re-renders. Reduced motion shows the
 * row at its final place at once.
 */
export default function StaggerItem({
  index = 0,
  resetKey,
  distance = 12,
  style,
  children,
}: Props) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : distance);
  const indexRef = useRef(index);
  indexRef.current = index;

  useEffect(() => {
    cancelAnimation(opacity);
    cancelAnimation(translateY);

    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }

    const delay = Math.min(indexRef.current, MAX_STEPS) * STAGGER_MS;
    opacity.value = 0;
    translateY.value = distance;
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: DURATION_MS, easing: Easing.out(Easing.cubic) })
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration: DURATION_MS, easing: Easing.out(Easing.cubic) })
    );
  }, [resetKey, reduceMotion, distance, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
