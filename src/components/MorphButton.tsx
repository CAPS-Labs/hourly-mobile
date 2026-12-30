import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  AccessibilityRole,
  AccessibilityState,
  Insets,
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
  LinearTransition,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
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
  /**
   * Every label this button can show. The button keeps the width of the
   * widest one in the layout, so it never pushes its neighbours around.
   */
  labels?: string[];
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
  /** Increment to play a short confirm pop on the button. */
  popKey?: number;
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

const LABEL_DURATION_MS = 160;
const COLOR_DURATION_MS = 180;

/** The pill grows and shrinks to its label with a short, soft transition. */
const PILL_TRANSITION = LinearTransition.duration(180).easing(
  Easing.out(Easing.cubic)
);

/**
 * A pill button that flows between modes instead of snapping: the label
 * cross-fades and slides, the background and border colours blend, and the
 * pill resizes to fit the new label. The outer layout box always keeps the
 * width of the widest label, so the morph never moves the button's neighbours.
 * It uses the same squishy press feel as the rest of the app and skips the
 * motion when reduced motion is on.
 */
export default function MorphButton({
  label,
  labels,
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
  popKey,
}: MorphButtonProps) {
  const reduceMotion = useReducedMotion();

  // The incoming and outgoing labels live in one state object so they are
  // committed together. There is never a frame with no label on show.
  const [labelState, setLabelState] = useState<{ current: string; outgoing: string | null }>({
    current: label,
    outgoing: null,
  });

  if (label !== labelState.current) {
    setLabelState({
      current: label,
      outgoing: reduceMotion ? null : labelState.current,
    });
  }

  const displayLabel = labelState.current;
  const outgoingLabel = labelState.outgoing;

  const progress = useSharedValue(active ? 1 : 0);
  const labelProgress = useSharedValue(1);

  // Split the caller's style into outer layout rules (margins, flex) and the
  // box rules (padding, radius) that both the reserved sizer and the pill use.
  const flatStyle = useMemo(
    () => (StyleSheet.flatten(style) ?? {}) as ViewStyle,
    [style]
  );
  const {
    padding,
    paddingHorizontal,
    paddingVertical,
    paddingLeft: stylePaddingLeft,
    paddingRight: stylePaddingRight,
    paddingTop,
    paddingBottom,
    borderRadius,
    backgroundColor: _styleBackground,
    borderColor: _styleBorderColor,
    borderWidth: styleBorderWidth,
    alignItems,
    justifyContent,
    ...outerStyle
  } = flatStyle;

  const borderWidthConstant = Math.max(
    borderWidth.idle,
    borderWidth.active,
    typeof styleBorderWidth === "number" ? styleBorderWidth : 0
  );

  const boxStyle: ViewStyle = {
    padding,
    paddingHorizontal,
    paddingVertical,
    paddingLeft: stylePaddingLeft,
    paddingRight: stylePaddingRight,
    paddingTop,
    paddingBottom,
    borderRadius,
    alignItems,
    justifyContent,
  };

  const allLabels = useMemo(() => {
    const seen: string[] = [label];

    for (const entry of labels ?? []) {
      if (!seen.includes(entry)) {
        seen.push(entry);
      }
    }

    return seen;
  }, [label, labels]);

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

  useLayoutEffect(() => {
    if (outgoingLabel === null) {
      labelProgress.value = 1;
      return;
    }

    if (reduceMotion) {
      labelProgress.value = 1;
      setLabelState((state) =>
        state.outgoing === null ? state : { ...state, outgoing: null }
      );
      return;
    }

    const clearOutgoing = () => {
      setLabelState((state) =>
        state.outgoing === outgoingLabel ? { ...state, outgoing: null } : state
      );
    };

    labelProgress.value = 0;
    labelProgress.value = withTiming(
      1,
      { duration: LABEL_DURATION_MS, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(clearOutgoing)();
        }
      }
    );
  }, [displayLabel, outgoingLabel, labelProgress, reduceMotion]);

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

  if (!morphWidth) {
    return (
      <SquishyPressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={accessibilityState}
        hitSlop={hitSlop}
        testID={testID}
        pressedScale={pressedScale}
        popKey={popKey}
        style={[
          styles.Button,
          style,
          animatedContainerStyle,
          { borderWidth: borderWidthConstant },
        ] as StyleProp<ViewStyle>}
      >
        <View style={styles.LabelBox}>
          <Animated.Text
            numberOfLines={1}
            style={[styles.Label, textStyle, animatedTextStyle, incomingLabelStyle]}
          >
            {displayLabel}
          </Animated.Text>

          {outgoingLabel !== null && (
            <Animated.View
              pointerEvents="none"
              aria-hidden
              style={[styles.OutgoingStretch, outgoingLabelStyle]}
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
      </SquishyPressable>
    );
  }

  return (
    <SquishyPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={accessibilityState}
      hitSlop={hitSlop}
      testID={testID}
      pressedScale={pressedScale}
      popKey={popKey}
      style={[styles.Pressable, outerStyle] as StyleProp<ViewStyle>}
    >
      <View style={styles.Stage}>
        {/* Invisible sizer: keeps the layout box the size of the widest label
            from the very first render, so neighbours never reflow. */}
        <View
          pointerEvents="none"
          style={[
            boxStyle,
            styles.Sizer,
            { borderWidth: borderWidthConstant },
          ]}
          accessible={false}
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <View style={styles.SizerColumn}>
            {allLabels.map((entry) => (
              <View
                key={entry}
                style={entry === displayLabel ? undefined : styles.SizerItemCollapsed}
              >
                <Text numberOfLines={1} style={[styles.Label, textStyle]}>
                  {entry}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Visible pill: it sizes itself to the label on show and transitions
            its width inside the reserved box, anchored to the right edge. Its
            width always comes from real layout, so the label is never squeezed
            into a wrapped or clipped second line. */}
        <Animated.View
          layout={reduceMotion ? undefined : PILL_TRANSITION}
          pointerEvents="none"
          style={[
            styles.Pill,
            boxStyle,
            { borderWidth: borderWidthConstant },
            animatedContainerStyle,
          ]}
        >
          <View style={styles.LabelBox}>
            <Animated.Text
              numberOfLines={1}
              style={[styles.Label, textStyle, animatedTextStyle, incomingLabelStyle]}
            >
              {displayLabel}
            </Animated.Text>

            {outgoingLabel !== null && (
              <Animated.View
                pointerEvents="none"
                aria-hidden
                style={[styles.OutgoingStretch, outgoingLabelStyle]}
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
        </Animated.View>
      </View>
    </SquishyPressable>
  );
}

const styles = StyleSheet.create({
  Button: {
    alignItems: "center",
    justifyContent: "center",
  },
  Pressable: {
    alignSelf: "flex-start",
  },
  Stage: {
    position: "relative",
  },
  Sizer: {
    opacity: 0,
    borderColor: "transparent",
  },
  SizerColumn: {
    flexDirection: "column",
    alignItems: "flex-start",
  },
  // Note: other labels keep their width but take no height, so the box is as
  // wide as the widest label and as tall as one label.
  SizerItemCollapsed: {
    height: 0,
  },
  Pill: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  LabelBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  Label: {
    flexShrink: 0,
    includeFontPadding: false,
  },
  OutgoingStretch: {
    position: "absolute",
    left: -200,
    right: -200,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
});
