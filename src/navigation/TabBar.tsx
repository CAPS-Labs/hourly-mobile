import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Reanimated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import SquishyPressable from "../components/SquishyPressable";
import { Colors, FontSize } from "../constants/colors";

/** Width of the active underline marker in pixels. */
const MARKER_WIDTH = 28;

/**
 * One tab cell: a soft pill behind the label gets a quick springy bounce when
 * its tab becomes active. The label text itself never scales, so the phone
 * keeps it sharp instead of stretching a cached bitmap.
 */
function TabItem({
  label,
  accessibilityLabel,
  focused,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  focused: boolean;
  onPress: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const pillScale = useSharedValue(1);
  const pillOpacity = useSharedValue(focused ? 1 : 0);
  const wasFocused = useRef(focused);

  useEffect(() => {
    if (focused && !wasFocused.current) {
      if (reduceMotion) {
        cancelAnimation(pillScale);
        cancelAnimation(pillOpacity);
        pillScale.value = 1;
        pillOpacity.value = 1;
      } else {
        pillOpacity.value = withTiming(1, { duration: 140 });
        // Run the settle spring only after the rise finishes. Chaining them
        // with withSequence made the second spring start early on web.
        pillScale.value = withSpring(
          1.12,
          { damping: 32, stiffness: 900, mass: 0.45 },
          (finished) => {
            if (finished) {
              pillScale.value = withSpring(1, { damping: 34, stiffness: 700, mass: 0.45 });
            }
          }
        );
      }
    } else if (!focused && wasFocused.current) {
      if (reduceMotion) {
        cancelAnimation(pillScale);
        cancelAnimation(pillOpacity);
        pillScale.value = 1;
        pillOpacity.value = 0;
      } else {
        pillOpacity.value = withTiming(0, { duration: 140 });
        pillScale.value = withSpring(1, { damping: 34, stiffness: 700, mass: 0.45 });
      }
    }

    wasFocused.current = focused;
  }, [focused, pillOpacity, pillScale, reduceMotion]);

  useEffect(
    () => () => {
      cancelAnimation(pillScale);
      cancelAnimation(pillOpacity);
    },
    [pillOpacity, pillScale]
  );

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
    transform: [{ scale: pillScale.value }],
  }));

  return (
    <SquishyPressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={accessibilityLabel}
      style={styles.Tab}
      pressedScale={0.94}
    >
      <View style={styles.TabContent}>
        <Reanimated.View pointerEvents="none" style={[styles.Pill, pillStyle]} />
        <Text style={[styles.Label, focused ? styles.LabelActive : styles.LabelInactive]}>
          {label}
        </Text>
      </View>
    </SquishyPressable>
  );
}

/**
 * The bottom tab bar: text-only tabs with a small underline that slides to the
 * active tab on a spring. Each tab takes an equal share of the width, so every
 * label stays centered in its own share of the bar.
 */
export default function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const markerX = useRef(new Animated.Value(0)).current;
  const markerScaleX = useRef(new Animated.Value(1)).current;
  const measured = useRef(false);
  const lastIndex = useRef(state.index);

  const tabCount = state.routes.length;
  const cellWidth = tabCount > 0 ? barWidth / tabCount : 0;
  const useNativeDriver = Platform.OS !== "web";

  // Place the underline at the center of the active tab's share. The first
  // placement snaps; later tab changes slide on a soft spring.
  useEffect(() => {
    if (cellWidth <= 0) {
      return;
    }

    const target = state.index * cellWidth + (cellWidth - MARKER_WIDTH) / 2;
    const indexChanged = lastIndex.current !== state.index;
    lastIndex.current = state.index;

    if (!measured.current) {
      measured.current = true;
      markerX.setValue(target);
      markerScaleX.setValue(1);
      return;
    }

    if (reduceMotion) {
      markerX.setValue(target);
      markerScaleX.setValue(1);
      return;
    }

    const animations: Animated.CompositeAnimation[] = [
      Animated.spring(markerX, {
        toValue: target,
        damping: 18,
        stiffness: 190,
        mass: 0.8,
        useNativeDriver,
      }),
    ];

    if (indexChanged) {
      markerScaleX.setValue(1);
      animations.push(
        Animated.sequence([
          Animated.spring(markerScaleX, {
            toValue: 1.18,
            damping: 16,
            stiffness: 260,
            mass: 0.5,
            useNativeDriver,
          }),
          Animated.spring(markerScaleX, {
            toValue: 1,
            damping: 14,
            stiffness: 220,
            mass: 0.6,
            useNativeDriver,
          }),
        ])
      );
    } else {
      markerScaleX.setValue(1);
    }

    const animation = Animated.parallel(animations);
    animation.start();

    return () => animation.stop();
  }, [cellWidth, markerScaleX, markerX, state.index, useNativeDriver, reduceMotion]);

  return (
    <View
      onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
      style={[styles.Bar, { paddingBottom: insets.bottom }]}
    >
      <View style={styles.Row}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const labelOption = options.tabBarLabel;
          const label =
            typeof labelOption === "string"
              ? labelOption
              : options.title ?? route.name;

          const onPress = () => {
            if (focused) {
              return;
            }

            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });

            if (!event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          return (
            <TabItem
              key={route.key}
              label={label}
              accessibilityLabel={
                options.tabBarAccessibilityLabel ??
                (typeof label === "string" ? label : route.name)
              }
              focused={focused}
              onPress={onPress}
            />
          );
        })}
      </View>

      {cellWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.Marker,
            {
              bottom: insets.bottom + 8,
              width: MARKER_WIDTH,
              transform: [{ translateX: markerX }, { scaleX: markerScaleX }],
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  Bar: {
    backgroundColor: Colors.background,
    borderTopWidth: 0,
  },
  Row: {
    flexDirection: "row",
    alignItems: "stretch",
    height: 56,
  },
  Tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  TabContent: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  Pill: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: Colors.surfaceSoft,
  },
  Label: {
    fontSize: FontSize.label,
    textAlign: "center",
  },
  LabelActive: {
    color: Colors.text,
    fontWeight: "600",
  },
  LabelInactive: {
    color: Colors.tabInactive,
    fontWeight: "500",
  },
  Marker: {
    position: "absolute",
    left: 0,
    height: 3,
    borderRadius: 999,
    backgroundColor: Colors.success,
  },
});
