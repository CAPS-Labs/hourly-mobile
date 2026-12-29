import React from "react";
import { Pressable, StyleProp, ViewStyle } from "react-native";
import type { PressableProps } from "react-native";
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

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type SquishyPressableProps = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  /** How far the button shrinks while held. */
  pressedScale?: number;
  /** Increment to play a short confirm pop (scale to 1.05 and back). */
  popKey?: number;
};

/**
 * A pressable with a soft, springy squish. Primary buttons and small chips use
 * it so every press in the app has the same organic feel. Reduced motion turns
 * the spring off and leaves the button still.
 */
export default function SquishyPressable({
  style,
  children,
  disabled,
  onPressIn,
  onPressOut,
  pressedScale = 0.96,
  popKey,
  ...rest
}: SquishyPressableProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const lastPopKey = React.useRef(popKey);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  React.useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(scale);
      scale.value = 1;
    }
  }, [reduceMotion, scale]);

  React.useEffect(() => {
    if (popKey === undefined || popKey === lastPopKey.current) {
      return;
    }

    lastPopKey.current = popKey;

    if (reduceMotion) {
      return;
    }

    cancelAnimation(scale);
    scale.value = withSequence(
      withTiming(1.05, { duration: 70, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 90, easing: Easing.inOut(Easing.quad) })
    );
  }, [popKey, reduceMotion, scale]);

  React.useEffect(
    () => () => {
      cancelAnimation(scale);
    },
    [scale]
  );

  const handlePressIn: PressableProps["onPressIn"] = (event) => {
    if (!disabled && !reduceMotion) {
      scale.value = withSpring(pressedScale, {
        damping: 18,
        stiffness: 460,
        mass: 0.5,
      });
    }

    onPressIn?.(event);
  };

  const handlePressOut: PressableProps["onPressOut"] = (event) => {
    if (!disabled && !reduceMotion) {
      scale.value = withSpring(1, {
        damping: 12,
        stiffness: 300,
        mass: 0.65,
      });
    }

    onPressOut?.(event);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
