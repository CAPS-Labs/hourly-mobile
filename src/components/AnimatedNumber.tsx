import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleProp, Text, TextStyle } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

type Props = {
  /** The number to show once the animation settles. */
  value: number;
  style?: StyleProp<TextStyle>;
  /** Formats the number, for example with thousands separators. */
  format?: (value: number) => string;
  /** How long the count takes in milliseconds. */
  duration?: number;
};

const DEFAULT_DURATION_MS = 450;

/** Rounds an in-between value to the same precision as the final value. */
function roundFor(target: number, raw: number): number {
  const factor = Number.isInteger(target) ? 1 : 10;
  return Math.round(raw * factor) / factor;
}

/**
 * A number that counts up or down to its new value with a short tween, on
 * mount and whenever the value changes. Reduced motion shows the value at once.
 */
export default function AnimatedNumber({
  value,
  style,
  format,
  duration = DEFAULT_DURATION_MS,
}: Props) {
  const reduceMotion = useReducedMotion();
  const anim = useRef(new Animated.Value(reduceMotion ? value : 0)).current;
  const targetRef = useRef(value);
  targetRef.current = value;
  const rawRef = useRef(reduceMotion ? value : 0);
  const mountedRef = useRef(false);
  const [display, setDisplay] = useState(reduceMotion ? value : 0);

  const formatValue = (number: number) => (format ? format(number) : String(number));

  useEffect(() => {
    const listenerId = anim.addListener(({ value: raw }) => {
      rawRef.current = raw;
      // Round only in-between frames; the finished value is shown exactly.
      setDisplay(roundFor(targetRef.current, raw));
    });

    return () => anim.removeListener(listenerId);
  }, [anim]);

  useEffect(() => {
    if (reduceMotion) {
      anim.stopAnimation();
      anim.setValue(value);
      rawRef.current = value;
      setDisplay(value);
      mountedRef.current = true;
      return;
    }

    anim.stopAnimation();

    if (!mountedRef.current) {
      mountedRef.current = true;
      anim.setValue(0);
      rawRef.current = 0;
      setDisplay(roundFor(value, 0));
    }

    const animation = Animated.timing(anim, {
      toValue: value,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });

    animation.start(({ finished }) => {
      if (finished) {
        rawRef.current = value;
        setDisplay(value);
      }
    });

    return () => {
      animation.stop();
    };
  }, [value, reduceMotion, duration, anim]);

  return (
    <Text style={style} accessibilityLabel={formatValue(value)}>
      {formatValue(display)}
    </Text>
  );
}
