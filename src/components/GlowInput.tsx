import React, { forwardRef } from "react";
import {
  Platform,
  StyleSheet,
  TextInput,
  TextInputProps,
} from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Colors, successAlpha } from "../constants/colors";

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

type FocusEvent = Parameters<NonNullable<TextInputProps["onFocus"]>>[0];

type GlowInputProps = TextInputProps & {
  /** Keeps the error border instead of blending to the green focus border. */
  hasError?: boolean;
};

/**
 * TextInput wrapper used by every form. On focus the border blends to the
 * app's soft green and a quiet green glow fades in, instead of a hard browser
 * or platform outline. Padding, layout and every passed prop stay untouched,
 * refs and focus/blur handlers are forwarded, and reduced motion snaps the
 * border and glow straight to their end state.
 */
const GlowInput = forwardRef<TextInput, GlowInputProps>(function GlowInput(
  { style, onFocus, onBlur, keyboardAppearance, hasError = false, ...rest },
  ref
) {
  const reduceMotion = useReducedMotion();
  const focus = useSharedValue(0);
  const flat = StyleSheet.flatten(style);
  const baseBorder =
    flat && typeof flat.borderColor === "string" ? flat.borderColor : Colors.fieldBorder;

  const animateTo = (toValue: number) => {
    if (reduceMotion) {
      focus.value = toValue;
      return;
    }

    focus.value = withTiming(toValue, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    });
  };

  const handleFocus = (event: FocusEvent) => {
    animateTo(1);
    onFocus?.(event);
  };

  const handleBlur = (event: FocusEvent) => {
    animateTo(0);
    onBlur?.(event);
  };

  const glowStyle = useAnimatedStyle(() => {
    const borderColor = hasError
      ? baseBorder
      : interpolateColor(
          focus.value,
          [0, 1],
          [baseBorder, Colors.success]
        );
    const glow = hasError ? 0 : focus.value * 0.45;
    const radius = hasError ? 0 : focus.value * 8;

    if (Platform.OS === "web") {
      return {
        borderColor,
        boxShadow: `0 0 ${radius}px ${successAlpha(glow)}`,
      };
    }

    return {
      borderColor,
      shadowColor: Colors.success,
      shadowOpacity: focus.value * 0.5,
      shadowRadius: radius,
      shadowOffset: { width: 0, height: 0 },
    };
  }, [baseBorder, hasError]);

  return (
    <AnimatedTextInput
      ref={ref as never}
      {...rest}
      keyboardAppearance={keyboardAppearance ?? "dark"}
      onFocus={handleFocus}
      onBlur={handleBlur}
      style={[
        style,
        glowStyle,
        Platform.OS === "web" ? ({ outlineStyle: "none" } as never) : null,
      ] as never}
    />
  );
});

export default GlowInput;
