import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { Colors } from "../constants/colors";

const RISE_DISTANCE = 24;

type SheetModalProps = {
  visible: boolean;
  /** Transparent modals draw over the screen; opaque ones fill it. */
  transparent?: boolean;
  onRequestClose?: () => void;
  /** Tapping outside the sheet closes it, like a bottom sheet. */
  onBackdropPress?: () => void;
  /** Accessibility label for the outside-tap area, when it has one. */
  backdropAccessibilityLabel?: string;
  /** Outer backdrop or full-screen layout style. */
  containerStyle?: StyleProp<ViewStyle>;
  /** Style of the panel that rises in. */
  sheetStyle?: StyleProp<ViewStyle>;
  /** Extra backdrop controls that sit under the sheet. */
  backdropChildren?: React.ReactNode;
  sheetAccessibilityViewIsModal?: boolean;
  children: React.ReactNode;
};

/**
 * Modal wrapper that rises in from 24px below with a gentle spring overshoot
 * while the backdrop fades in. Closing plays the reverse briefly before the
 * Modal is removed. Reduced motion jumps straight to the open or closed state.
 * All layout still comes from the caller's existing styles, so nothing moves
 * once the entrance settles.
 */
export default function SheetModal({
  visible,
  transparent = true,
  onRequestClose,
  onBackdropPress,
  backdropAccessibilityLabel,
  containerStyle,
  sheetStyle,
  backdropChildren,
  sheetAccessibilityViewIsModal,
  children,
}: SheetModalProps) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const opacity = useRef(new Animated.Value(visible && reduceMotion ? 1 : 0)).current;
  const translateY = useRef(
    new Animated.Value(visible && reduceMotion ? 0 : RISE_DISTANCE)
  ).current;

  useEffect(() => {
    const useNativeDriver = Platform.OS !== "web";
    let animation: Animated.CompositeAnimation | null = null;

    if (visible) {
      mountedRef.current = true;
      setMounted(true);
      opacity.setValue(reduceMotion ? 1 : 0);
      translateY.setValue(reduceMotion ? 0 : RISE_DISTANCE);

      if (!reduceMotion) {
        animation = Animated.parallel([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 190,
            easing: Easing.out(Easing.cubic),
            useNativeDriver,
          }),
          Animated.spring(translateY, {
            toValue: 0,
            damping: 16,
            stiffness: 230,
            mass: 0.85,
            useNativeDriver,
          }),
        ]);
        animation.start();
      }

      return () => animation?.stop();
    }

    if (!mountedRef.current) {
      return;
    }

    if (reduceMotion) {
      opacity.setValue(0);
      translateY.setValue(RISE_DISTANCE);
      mountedRef.current = false;
      setMounted(false);
      return;
    }

    animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(translateY, {
        toValue: 18,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver,
      }),
    ]);
    animation.start(({ finished }) => {
      if (finished) {
        mountedRef.current = false;
        setMounted(false);
      }
    });

    return () => animation?.stop();
  }, [visible, reduceMotion, opacity, translateY]);

  return (
    <Modal
      visible={mounted}
      transparent={transparent}
      animationType="none"
      onRequestClose={onRequestClose}
    >
      {transparent ? (
        <Animated.View style={[styles.Fill, containerStyle, { opacity }]}>
          {onBackdropPress && (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={onBackdropPress}
              accessibilityRole={backdropAccessibilityLabel ? "button" : undefined}
              accessibilityLabel={backdropAccessibilityLabel}
            />
          )}
          {backdropChildren}
          <Animated.View
            accessibilityViewIsModal={sheetAccessibilityViewIsModal}
            style={[sheetStyle, { transform: [{ translateY }] }]}
          >
            {children}
          </Animated.View>
        </Animated.View>
      ) : (
        <View style={styles.OpaqueRoot}>
          <Animated.View
            style={[
              styles.Fill,
              sheetStyle,
              { opacity, transform: [{ translateY }] },
            ]}
          >
            {children}
          </Animated.View>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  Fill: {
    flex: 1,
  },
  OpaqueRoot: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
