import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityRole,
  AccessibilityState,
  Insets,
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { Colors } from "../constants/colors";
import SquishyPressable from "./SquishyPressable";

/** Colours a button morphs between when it switches between two modes. */
export type MorphPalette = {
  background: string;
  border: string;
  text: string;
};

type MorphButtonProps = {
  /** The label to show after the current state change. */
  label: string;
  onPress: () => void;
  /** The "on" state of a toggle button, e.g. Signed Up. */
  active?: boolean;
  disabled?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  hitSlop?: Insets | number;
  testID?: string;
  /** Layout and shape styles, such as padding, radius and margins. */
  style?: StyleProp<ViewStyle>;
  /** Font styles for the label. Text colour comes from the palette. */
  textStyle?: StyleProp<TextStyle>;
  /** The idle and active colours. Defaults to the filled/outlined primary pill. */
  palette?: { idle: MorphPalette; active: MorphPalette };
  /** Border width in each mode, so the label does not shift the layout. */
  borderWidth?: { idle: number; active: number };
  /** Animate the button width to fit the new label. Turn off for full-width buttons. */
  morphWidth?: boolean;
  pressedScale?: number;
};

const DEFAULT_PALETTE: { idle: MorphPalette; active: MorphPalette } = {
  idle: {
    background: Colors.primary,
    border: Colors.primary,
    text: Colors.text,
  },
  active: {
    background: Colors.primaryClear,
    border: Colors.primary,
    text: Colors.secondaryText,
  },
};

const DEFAULT_BORDER_WIDTH = { idle: 0, active: 1 };

const LABEL_DURATION_MS = 220;
const COLOR_DURATION_MS = 240;

const WIDTH_SPRING = {
  damping: 16,
  stiffness: 240,
  mass: 0.7,
};

/**
 * A pill button that flows between modes instead of snapping: the label
 * cross-fades and slides, the background and border colours blend, and the
 * width springs to fit the new label. It uses the same squishy press feel as
 * the rest of the app and skips the motion when reduced motion is on.
 */
export default function MorphButton({
  label,
  onPress,
  active = false,
  disabled = false,
  accessibilityRole = "button",
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  testID,
  style,
  textStyle,
  palette = DEFAULT_PALETTE,
  borderWidth = DEFAULT_BORDER_WIDTH,
  morphWidth = true,
  pressedScale = 0.96,
}: MorphButtonProps) {
  const reduceMotion = useReducedMotion();

  const [displayLabel, setDisplayLabel] = useState(label);
  const [outgoingLabel, setOutgoingLabel] = useState<string | null>(null);

  const progress = useSharedValue(active ? 1 : 0);
  const labelProgress = useSharedValue(1);

  // Width morph measurement: the button keeps its natural width at rest. The
  // first layout records the horizontal padding, then later labels animate to
  // the width that fits them.
  const widthValue = useSharedValue(0);
  const [widthLocked, setWidthLocked] = useState(false);
  const buttonWidthRef = useRef(0);
  const labelWidthRef = useRef(0);
  const chromeRef = useRef<number | null>(null);
  const measuredLabelRef = useRef<string | null>(null);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = active ? 1 : 0;
      return;
    }

    progress.value = withTiming(active ? 1 : 0, {
      duration: COLOR_DURATION_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [active, progress, reduceMotion]);

  useEffect(() => {
    if (label === displayLabel) {
      return;
    }

    if (reduceMotion) {
      setDisplayLabel(label);
      setOutgoingLabel(null);
      labelProgress.value = 1;
      return;
    }

    setOutgoingLabel(displayLabel);
    setDisplayLabel(label);
    labelProgress.value = 0;
    labelProgress.value = withTiming(
      1,
      { duration: LABEL_DURATION_MS, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(setOutgoingLabel)(null);
        }
      }
    );
  }, [displayLabel, label, labelProgress, reduceMotion]);

  const handleButtonLayout = (event: LayoutChangeEvent) => {
    if (!morphWidth || chromeRef.current !== null) {
      return;
    }

    const width = event.nativeEvent.layout.width;

    if (width <= 0) {
      return;
    }

    buttonWidthRef.current = width;

    if (labelWidthRef.current > 0) {
      const border = active ? borderWidth.active : borderWidth.idle;
      chromeRef.current = Math.max(0, width - labelWidthRef.current - border * 2);
      widthValue.value = width;
      setWidthLocked(true);
    }
  };

  const handleLabelLayout = (measuredLabel: string, width: number) => {
    if (!morphWidth || width <= 0) {
      return;
    }

    labelWidthRef.current = width;

    if (chromeRef.current === null) {
      if (buttonWidthRef.current > 0) {
        const border = active ? borderWidth.active : borderWidth.idle;
        chromeRef.current = Math.max(
          0,
          buttonWidthRef.current - width - border * 2
        );
        widthValue.value = buttonWidthRef.current;
        setWidthLocked(true);
      }

      measuredLabelRef.current = measuredLabel;
      return;
    }

    if (measuredLabelRef.current === measuredLabel) {
      return;
    }

    measuredLabelRef.current = measuredLabel;
    const targetBorder = active ? borderWidth.active : borderWidth.idle;
    const target = width + chromeRef.current + targetBorder * 2;

    if (reduceMotion) {
      widthValue.value = target;
    } else {
      widthValue.value = withSpring(target, WIDTH_SPRING);
    }
  };

  const animatedContainerStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [palette.idle.background, palette.active.background]
    ),
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      [palette.idle.border, palette.active.border]
    ),
    borderWidth: interpolate(
      progress.value,
      [0, 1],
      [borderWidth.idle, borderWidth.active]
    ),
  }));

  const animatedWidthStyle = useAnimatedStyle(() => ({
    width: widthValue.value,
  }));

  const animatedTextStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      progress.value,
      [0, 1],
      [palette.idle.text, palette.active.text]
    ),
  }));

  const incomingLabelStyle = useAnimatedStyle(() => ({
    opacity: labelProgress.value,
    transform: [{ translateY: interpolate(labelProgress.value, [0, 1], [5, 0]) }],
  }));

  const outgoingLabelStyle = useAnimatedStyle(() => ({
    opacity: 1 - labelProgress.value,
    transform: [{ translateY: interpolate(labelProgress.value, [0, 1], [0, -5]) }],
  }));

  return (
    <SquishyPressable
      onPress={onPress}
      onLayout={handleButtonLayout}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={accessibilityState}
      hitSlop={hitSlop}
      testID={testID}
      pressedScale={pressedScale}
      style={[
        styles.Button,
        style,
        animatedContainerStyle,
        morphWidth && widthLocked && animatedWidthStyle,
      ] as StyleProp<ViewStyle>}
    >
      <View style={styles.LabelBox}>
        <Animated.Text
          numberOfLines={1}
          style={[
            styles.Label,
            textStyle,
            animatedTextStyle,
            incomingLabelStyle,
          ]}
        >
          {displayLabel}
        </Animated.Text>

        {outgoingLabel !== null && (
          <Animated.View
            pointerEvents="none"
            aria-hidden
            style={[styles.OutgoingWrap, outgoingLabelStyle]}
          >
            <Animated.Text
              numberOfLines={1}
              style={[styles.Label, textStyle, animatedTextStyle]}
            >
              {outgoingLabel}
            </Animated.Text>
          </Animated.View>
        )}
      </View>

      {morphWidth && (
        <View
          pointerEvents="none"
          style={styles.Measure}
          accessible={false}
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Text
            numberOfLines={1}
            onLayout={(event) =>
              handleLabelLayout(label, event.nativeEvent.layout.width)
            }
            style={[styles.Label, textStyle, styles.MeasureText]}
          >
            {label}
          </Text>
        </View>
      )}
    </SquishyPressable>
  );
}

const styles = StyleSheet.create({
  Button: {
    alignItems: "center",
    justifyContent: "center",
  },
  LabelBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  Label: {
    flexShrink: 0,
    includeFontPadding: false,
  },
  OutgoingWrap: {
    position: "absolute",
    left: -160,
    right: -160,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  Measure: {
    position: "absolute",
    left: 0,
    top: 0,
    opacity: 0,
    pointerEvents: "none",
  },
  MeasureText: {
    position: "absolute",
    left: 0,
    top: 0,
  },
});
