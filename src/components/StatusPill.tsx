import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from "react-native";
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

export type RequestStatus = "pending" | "approved" | "denied" | "goal";

type Props = {
  status: RequestStatus;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

const ORDER: RequestStatus[] = ["pending", "approved", "denied", "goal"];

const LABELS: Record<RequestStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  denied: "Denied",
  goal: "Goal met",
};

const PALETTE: Record<RequestStatus, { background: string; text: string }> = {
  pending: { background: Colors.accentBlueSoft, text: Colors.accentBlue },
  approved: { background: Colors.successSoft, text: Colors.success },
  denied: { background: Colors.dangerSoft, text: Colors.danger },
  goal: { background: Colors.successSoft, text: Colors.success },
};

const PADDING_HORIZONTAL = 10;
const LABEL_DURATION_MS = 160;
const COLOR_DURATION_MS = 180;
const WIDTH_SPRING = { damping: 20, stiffness: 320, mass: 0.6 };

/**
 * A status pill that flows between Pending, Approved and Denied: the label
 * cross-fades and slides, the colours blend, and the pill springs to the new
 * label width inside a box reserved for the widest label. There are never
 * blank frames or ellipses. Reduced motion jumps straight to the new state.
 */
export default function StatusPill({ status, style, textStyle }: Props) {
  const reduceMotion = useReducedMotion();
  const label = LABELS[status];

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

  const progress = useSharedValue(ORDER.indexOf(status));
  const labelProgress = useSharedValue(1);

  const widthsRef = useRef<Record<string, number>>({});
  const [measureVersion, setMeasureVersion] = useState(0);
  const pillSizedRef = useRef(false);
  const [pillSized, setPillSized] = useState(false);
  const lastWidthLabelRef = useRef<string | null>(null);
  const widthValue = useSharedValue(0);

  const handleMeasure = (measuredLabel: string, width: number) => {
    if (width <= 0) {
      return;
    }

    if (widthsRef.current[measuredLabel] === width) {
      return;
    }

    widthsRef.current[measuredLabel] = width;
    setMeasureVersion((version) => version + 1);
  };

  useEffect(() => {
    const target = ORDER.indexOf(status);

    if (reduceMotion) {
      progress.value = target;
      return;
    }

    progress.value = withTiming(target, {
      duration: COLOR_DURATION_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [status, progress, reduceMotion]);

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

  useEffect(() => {
    const measured = widthsRef.current[label];

    if (measured == null) {
      return;
    }

    const target = measured + PADDING_HORIZONTAL * 2;

    if (!pillSizedRef.current) {
      pillSizedRef.current = true;
      lastWidthLabelRef.current = label;
      widthValue.value = target;
      setPillSized(true);
      return;
    }

    if (lastWidthLabelRef.current === label) {
      widthValue.value = target;
      return;
    }

    lastWidthLabelRef.current = label;

    if (reduceMotion) {
      widthValue.value = target;
    } else {
      widthValue.value = withSpring(target, WIDTH_SPRING);
    }
  }, [label, measureVersion, reduceMotion, widthValue]);

  const animatedContainerStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1, 2, 3],
      [
        PALETTE.pending.background,
        PALETTE.approved.background,
        PALETTE.denied.background,
        PALETTE.goal.background,
      ]
    ),
  }));

  const animatedPillWidthStyle = useAnimatedStyle(() => ({
    width: widthValue.value,
  }));

  const animatedTextStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      progress.value,
      [0, 1, 2, 3],
      [
        PALETTE.pending.text,
        PALETTE.approved.text,
        PALETTE.denied.text,
        PALETTE.goal.text,
      ]
    ),
  }));

  const incomingLabelStyle = useAnimatedStyle(() => ({
    opacity: labelProgress.value,
    transform: [{ translateY: interpolate(labelProgress.value, [0, 1], [4, 0]) }],
  }));

  const outgoingLabelStyle = useAnimatedStyle(() => ({
    opacity: 1 - labelProgress.value,
    transform: [{ translateY: interpolate(labelProgress.value, [0, 1], [0, -4]) }],
  }));

  return (
    <View style={[styles.Stage, style]}>
      {/* Invisible sizer: reserves the width of the widest status label. */}
      <View
        pointerEvents="none"
        style={styles.Sizer}
        accessible={false}
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {ORDER.map((entry) => (
          <View
            key={entry}
            style={entry === status ? undefined : styles.Collapsed}
          >
            <Text
              onLayout={(event) => handleMeasure(LABELS[entry], event.nativeEvent.layout.width)}
              style={[styles.Label, textStyle]}
            >
              {LABELS[entry]}
            </Text>
          </View>
        ))}
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.Pill,
          animatedContainerStyle,
          pillSized && animatedPillWidthStyle,
        ]}
      >
        <View style={styles.LabelBox}>
          <Animated.Text
            style={[styles.Label, textStyle, animatedTextStyle, incomingLabelStyle]}
          >
            {displayLabel}
          </Animated.Text>

          {outgoingLabel !== null && (
            <Animated.View
              pointerEvents="none"
              aria-hidden
              style={[styles.Outgoing, outgoingLabelStyle]}
            >
              <Animated.Text style={[styles.Label, textStyle, animatedTextStyle]}>
                {outgoingLabel}
              </Animated.Text>
            </Animated.View>
          )}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  Stage: {
    position: "relative",
    alignSelf: "flex-start",
  },
  Sizer: {
    opacity: 0,
    paddingVertical: 6,
    paddingHorizontal: PADDING_HORIZONTAL,
    borderRadius: 999,
  },
  Collapsed: {
    height: 0,
  },
  Pill: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: PADDING_HORIZONTAL,
  },
  LabelBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  Label: {
    color: Colors.accentBlue,
    fontSize: 11,
    fontWeight: "600",
    flexShrink: 0,
    includeFontPadding: false,
  },
  Outgoing: {
    position: "absolute",
    left: -100,
    right: -100,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
});
