import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import SquishyPressable from "../components/SquishyPressable";
import { Colors, FontSize } from "../constants/colors";

/** Width of the active underline marker in pixels. */
const MARKER_WIDTH = 28;
const ANIMATION_MS = 220;

/**
 * The bottom tab bar: text-only tabs with a small underline that slides to the
 * active tab. Each tab takes an equal share of the width, so every label stays
 * centered in its own share of the bar.
 */
export default function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const markerX = useRef(new Animated.Value(0)).current;
  const measured = useRef(false);

  const tabCount = state.routes.length;
  const cellWidth = tabCount > 0 ? barWidth / tabCount : 0;
  const useNativeDriver = Platform.OS !== "web";

  // Place the underline at the center of the active tab's share. The first
  // placement snaps; later tab changes slide.
  useEffect(() => {
    if (cellWidth <= 0) {
      return;
    }

    const target = state.index * cellWidth + (cellWidth - MARKER_WIDTH) / 2;

    if (!measured.current) {
      measured.current = true;
      markerX.setValue(target);
      return;
    }

    const animation = Animated.timing(markerX, {
      toValue: target,
      duration: ANIMATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    });
    animation.start();

    return () => animation.stop();
  }, [cellWidth, markerX, state.index, useNativeDriver]);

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
            <SquishyPressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={
                options.tabBarAccessibilityLabel ??
                (typeof label === "string" ? label : route.name)
              }
              style={styles.Tab}
              pressedScale={0.94}
            >
              <Text style={[styles.Label, focused ? styles.LabelActive : styles.LabelInactive]}>
                {label}
              </Text>
            </SquishyPressable>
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
              transform: [{ translateX: markerX }],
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
