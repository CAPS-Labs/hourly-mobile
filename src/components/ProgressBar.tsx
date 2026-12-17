import React, { useEffect, useRef, useState } from "react";
import { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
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
  /** Progress as a fraction from 0 to 1. */
  value: number;
  /** False while the screen is hidden, so a change pulses when it is seen. */
  active?: boolean;
  /** Track styles, such as height, colour and radius. */
  style?: StyleProp<ViewStyle>;
  /** Fill styles, such as height, colour and radius. */
  fillStyle?: StyleProp<ViewStyle>;
};

/**
 * A progress bar that fills from empty to its value when it appears and
 * springs to a new value with one small pulse when the value changes. The
 * track width is measured so the fill works in any container.
 */
export default function ProgressBar({ value, active = true, style, fillStyle }: Props) {
  const reduceMotion = useReducedMotion();
  const target = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const [trackWidth, setTrackWidth] = useState(0);
  const fraction = useSharedValue(reduceMotion ? target : 0);
  const pulse = useSharedValue(1);
  const startedRef = useRef(false);
  const lastTargetRef = useRef(reduceMotion ? target : 0);

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    setTrackWidth((current) => (Math.abs(current - width) < 0.5 ? current : width));
  };

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(fraction);
      cancelAnimation(pulse);
      fraction.value = target;
      pulse.value = 1;
      startedRef.current = true;
      lastTargetRef.current = target;
      return;
    }

    if (trackWidth <= 0) {
      return;
    }

    if (!startedRef.current) {
      startedRef.current = true;
      fraction.value = 0;
      fraction.value = withTiming(target, {
        duration: 520,
        easing: Easing.out(Easing.cubic),
      });
      lastTargetRef.current = target;
      return;
    }

    if (target === lastTargetRef.current || !active) {
      return;
    }

    lastTargetRef.current = target;
    fraction.value = withTiming(target, {
      duration: 360,
      easing: Easing.out(Easing.cubic),
    });
    pulse.value = 1;
    pulse.value = withSequence(
      withTiming(1.06, { duration: 140, easing: Easing.out(Easing.quad) }),
      withSpring(1, { damping: 12, stiffness: 260, mass: 0.6 })
    );
  }, [target, trackWidth, active, reduceMotion, fraction, pulse]);

  const fillWidthStyle = useAnimatedStyle(() => ({
    width: fraction.value * trackWidth,
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={handleLayout}
      style={[style, pulseStyle]}
    >
      <Animated.View style={[fillStyle, fillWidthStyle]} />
    </Animated.View>
  );
}
