import React from "react";
import { Pressable, StyleProp, ViewStyle } from "react-native";
import type { PressableProps } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type SquishyPressableProps = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  /** How far the button shrinks while held. */
  pressedScale?: number;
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
  ...rest
}: SquishyPressableProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  React.useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(scale);
      scale.value = 1;
    }
  }, [reduceMotion, scale]);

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
