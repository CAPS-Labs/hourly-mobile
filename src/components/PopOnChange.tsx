import React, { ReactNode, useEffect, useRef } from "react";
import { StyleProp, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

type Props = {
  /** The count being watched. It pops when this value changes. */
  value: number;
  /** False while the screen is hidden: a change pops when the screen returns. */
  active?: boolean;
  /** The peak scale of the pop. */
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * Pops its children to a slightly larger scale and springs back when the
 * watched count changes. Reduced motion leaves the size unchanged.
 */
export default function PopOnChange({
  value,
  active = true,
  scaleTo = 1.15,
  style,
  children,
}: Props) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const previousValueRef = useRef(value);
  const lastPoppedRef = useRef(value);
  const wasActiveRef = useRef(active);

  useEffect(() => {
    const changed = value !== previousValueRef.current;
    const becameActive = active && !wasActiveRef.current;

    previousValueRef.current = value;
    wasActiveRef.current = active;

    if (reduceMotion) {
      cancelAnimation(scale);
      scale.value = 1;
      lastPoppedRef.current = value;
      return;
    }

    const shouldPop =
      (changed && active) || (becameActive && value !== lastPoppedRef.current);

    if (!shouldPop) {
      return;
    }

    lastPoppedRef.current = value;
    cancelAnimation(scale);
    scale.value = 1;
    scale.value = withSequence(
      withTiming(scaleTo, { duration: 130, easing: Easing.out(Easing.quad) }),
      withSpring(1, { damping: 12, stiffness: 260, mass: 0.6 })
    );
  }, [value, active, reduceMotion, scale, scaleTo]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
