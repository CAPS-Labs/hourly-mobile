import React, { forwardRef, useCallback } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  ScrollViewProps,
  StyleSheet,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Colors } from "../constants/colors";

/** Scroll distance over which the top fade reaches full strength. */
const FADE_DISTANCE = 36;

/** Room below the safe-area top for the fade to taper into the content. */
const FADE_BELOW_STATUS_BAR = 28;

/** At least this tall on devices and web previews with no top inset. */
const MIN_FADE_HEIGHT = 44;

/** A scroll point past the top edge; reduced motion snaps the fade at this line. */
const FADE_SNAP_OFFSET = 4;

/**
 * A ScrollView with a soft background fade over the status-bar area. The fade
 * is invisible at rest, grows as content scrolls up behind the top edge, and
 * never takes touches. Reduced motion snaps the fade on and off instead of
 * easing its opacity.
 */
const TopFadeScrollView = forwardRef<ScrollViewInstance, ScrollViewProps>(function TopFadeScrollView(
  { children, onScroll, style, ...rest },
  ref
) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const fadeProgress = useSharedValue(0);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = event.nativeEvent.contentOffset.y;

      if (reduceMotion) {
        fadeProgress.value = offset > FADE_SNAP_OFFSET ? 1 : 0;
      } else {
        fadeProgress.value = Math.min(1, Math.max(0, offset / FADE_DISTANCE));
      }

      onScroll?.(event);
    },
    [fadeProgress, onScroll, reduceMotion]
  );

  const fadeStyle = useAnimatedStyle(() => ({
    opacity: fadeProgress.value,
  }));

  const fadeHeight = Math.max(insets.top + FADE_BELOW_STATUS_BAR, MIN_FADE_HEIGHT);

  return (
    <View style={[styles.Container, style]}>
      <ScrollView
        ref={ref}
        {...rest}
        style={styles.Scroll}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {children}
      </ScrollView>

      <Animated.View
        testID="top-fade"
        pointerEvents="none"
        style={[styles.Fade, { height: fadeHeight }, fadeStyle]}
      >
        <LinearGradient
          colors={[Colors.background, Colors.background, Colors.backgroundClear]}
          locations={[0, 0.55, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
});

export default TopFadeScrollView;

const styles = StyleSheet.create({
  Container: {
    flex: 1,
  },
  Scroll: {
    flex: 1,
  },
  Fade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 15,
  },
});
