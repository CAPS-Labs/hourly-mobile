import React, { useEffect } from "react";
import {
  Platform,
  RefreshControl,
  RefreshControlProps,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { Colors } from "../constants/colors";

type HourlyRefreshControlProps = RefreshControlProps & {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * A small Hourly refresh mark: a green clock-hand/leaf turning inside a dark
 * pill. It rotates while refreshing and stays still when reduced motion is on.
 */
export function HourlyRefreshIndicator({ label = "Refreshing…" }: { label?: string }) {
  const reduceMotion = useReducedMotion();
  const spin = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(spin);
      spin.value = 0;
      return;
    }

    spin.value = 0;
    spin.value = withRepeat(
      withTiming(1, { duration: 1050, easing: Easing.linear }),
      -1,
      false
    );

    return () => cancelAnimation(spin);
  }, [reduceMotion, spin]);

  const handStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }));

  return (
    <View
      style={styles.Indicator}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <View style={styles.Chip}>
        <Animated.View style={[styles.HandWrap, handStyle]}>
          <View style={styles.Hand} />
        </Animated.View>
        <View style={styles.Hub} />
      </View>
      <Text style={styles.Label}>{label}</Text>
    </View>
  );
}

/**
 * Drop-in replacement for ScrollView's RefreshControl. On native it keeps the
 * platform pull gesture (with the stock spinner tint hidden so the screen's
 * HourlyRefreshIndicator is the visible indicator). On web React Native's
 * RefreshControl is inert, so it simply passes the ScrollView through.
 */
export default function HourlyRefreshControl({
  refreshing,
  onRefresh,
  children,
  style,
  ...rest
}: HourlyRefreshControlProps) {
  if (Platform.OS === "web") {
    return <View style={[styles.WebWrap, style]}>{children}</View>;
  }

  return (
    <RefreshControl
      {...rest}
      style={style}
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor="transparent"
      colors={["transparent"]}
      progressBackgroundColor="transparent"
    >
      {children}
    </RefreshControl>
  );
}

const styles = StyleSheet.create({
  WebWrap: {
    flex: 1,
  },
  Indicator: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 8,
    backgroundColor: Colors.surfaceRaised,
    borderColor: Colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  Chip: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  HandWrap: {
    position: "absolute",
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  Hand: {
    width: 4,
    height: 9,
    borderRadius: 4,
    backgroundColor: Colors.success,
    // The hand starts at the center and points up, like a leaf on a clock.
    transform: [{ translateY: -4 }],
  },
  Hub: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.successBright,
  },
  Label: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
});
