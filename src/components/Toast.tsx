import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { Colors } from "../constants/colors";
import { useAuth } from "../context/AuthContext";
import { hapticTick } from "../utils/haptics";

/** How long a plain message stays on screen before the next one shows. */
const TOAST_MS = 3000;
/** Undo needs a moment longer to be readable and reachable. */
const ACTION_TOAST_MS = 5000;
/** Distance below its resting place the toast springs up from. */
const ENTER_OFFSET = 18;

type ToastKind = "success" | "error" | "neutral";
type DismissDirection = "auto" | "left" | "right" | "up";

export type ToastAction = {
  label: string;
  onPress: () => void;
};

type ToastMessage = {
  id: number;
  message: string;
  type: ToastKind;
  action?: ToastAction;
  duration: number;
};

type ToastValue = {
  /** Shows a short confirmation or error. Messages queue, one at a time. */
  showToast: (message: string, type?: ToastKind, action?: ToastAction) => void;
};

const ToastContext = createContext<ToastValue | null>(null);

export function useToast(): ToastValue {
  const value = useContext(ToastContext);

  if (!value) {
    throw new Error("useToast must be used inside ToastProvider");
  }

  return value;
}

/**
 * Confirms an action without taking over the screen. A created project or a
 * submitted hour post is otherwise invisible until the person navigates back.
 * An optional action (such as Undo) makes reversible actions safe too.
 *
 * The card springs up from below when it appears and can be flicked left,
 * right or up to dismiss it. A small drag that does not pass the threshold
 * springs back and the remaining display time resumes. Taps on the action
 * button are untouched, and reduced motion snaps everything in place.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [current, setCurrent] = useState<ToastMessage | null>(null);
  // The message on screen, read synchronously: a handler that calls showToast
  // after an await must not queue behind a toast that has already gone.
  const visible = useRef<ToastMessage | null>(null);
  const queued = useRef<ToastMessage[]>([]);
  const nextId = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deadline = useRef(0);
  const dragRemaining = useRef(0);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const { session } = useAuth();
  const sessionId = session?.userId ?? null;
  const lastSessionId = useRef(sessionId);

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);

  const advance = useCallback(() => {
    clearHideTimer();

    const [next, ...rest] = queued.current;
    queued.current = rest;
    visible.current = next ?? null;
    opacity.setValue(0);
    translateX.setValue(0);
    translateY.setValue(reduceMotion ? 0 : ENTER_OFFSET);
    setCurrent(next ?? null);
  }, [clearHideTimer, opacity, reduceMotion, translateX, translateY]);

  const dismissCurrent = useCallback(
    (direction: DismissDirection) => {
      clearHideTimer();

      const active = visible.current;

      if (!active) {
        return;
      }

      if (reduceMotion) {
        advance();
        return;
      }

      const useNativeDriver = Platform.OS !== "web";
      const targetX =
        direction === "left" ? -420 : direction === "right" ? 420 : 0;
      const targetY =
        direction === "up" ? -160 : direction === "auto" ? 10 : 0;

      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver,
        }),
        Animated.timing(translateX, {
          toValue: targetX,
          duration: 190,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }),
        Animated.timing(translateY, {
          toValue: targetY,
          duration: 190,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }),
      ]).start(() => {
        if (visible.current?.id === active.id) {
          advance();
        }
      });
    },
    [advance, clearHideTimer, opacity, reduceMotion, translateX, translateY]
  );

  const scheduleHide = useCallback(
    (ms: number) => {
      clearHideTimer();
      const wait = Math.max(50, ms);
      dragRemaining.current = wait;
      deadline.current = Date.now() + wait;
      hideTimer.current = setTimeout(() => {
        hideTimer.current = null;
        dismissCurrent("auto");
      }, wait);
    },
    [clearHideTimer, dismissCurrent]
  );
  const showToast = useCallback(
    (message: string, type: ToastKind = "success", action?: ToastAction) => {
      const next: ToastMessage = {
        id: nextId.current + 1,
        message,
        type,
        action,
        duration: action ? ACTION_TOAST_MS : TOAST_MS,
      };
      nextId.current = next.id;

      if (visible.current) {
        queued.current = [...queued.current, next];
        return;
      }

      visible.current = next;
      opacity.setValue(0);
      translateX.setValue(0);
      translateY.setValue(reduceMotion ? 0 : ENTER_OFFSET);
      setCurrent(next);
    },
    [opacity, reduceMotion, translateX, translateY]
  );

  const pressAction = useCallback(() => {
    const active = visible.current;

    if (!active?.action) {
      return;
    }

    clearHideTimer();

    const label = active.action.label;
    const run = active.action.onPress;

    if (/undo/i.test(label)) {
      void hapticTick();
    }

    // Clear the current toast first so an action that shows another message
    // does not queue behind the one that was just dismissed.
    advance();
    run();
  }, [advance, clearHideTimer]);

  // An Undo belongs to the session that showed it. Signing out clears the toast
  // on screen and everything queued, so the action cannot run afterwards.
  useEffect(() => {
    if (lastSessionId.current === sessionId) {
      return;
    }

    lastSessionId.current = sessionId;

    if (sessionId === null) {
      clearHideTimer();
      visible.current = null;
      queued.current = [];
      opacity.stopAnimation();
      translateX.stopAnimation();
      translateY.stopAnimation();
      opacity.setValue(0);
      translateX.setValue(0);
      translateY.setValue(0);
      setCurrent(null);
    }
  }, [clearHideTimer, opacity, sessionId, translateX, translateY]);

  useEffect(() => {
    if (!current) {
      return;
    }

    // Web ignores the native driver, so ask for it only where it exists.
    const useNativeDriver = Platform.OS !== "web";

    opacity.setValue(reduceMotion ? 1 : 0);
    translateX.setValue(0);

    if (reduceMotion) {
      translateY.setValue(0);
    } else {
      translateY.setValue(ENTER_OFFSET);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          damping: 11,
          stiffness: 210,
          mass: 0.7,
          useNativeDriver,
        }),
      ]).start();
    }

    if (Platform.OS !== "web") {
      AccessibilityInfo.announceForAccessibility(current.message);
    }

    scheduleHide(current.duration);

    return () => {
      clearHideTimer();
      opacity.stopAnimation();
      translateX.stopAnimation();
      translateY.stopAnimation();
    };
  }, [
    clearHideTimer,
    current,
    opacity,
    reduceMotion,
    scheduleHide,
    translateX,
    translateY,
  ]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) => {
          if (!visible.current) {
            return false;
          }

          const horizontal =
            Math.abs(gesture.dx) > 8 &&
            Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2;
          const upward =
            gesture.dy < -8 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.2;

          return horizontal || upward;
        },
        onPanResponderGrant: () => {
          clearHideTimer();
          dragRemaining.current = Math.max(0, deadline.current - Date.now());
          opacity.stopAnimation();
          translateX.stopAnimation();
          translateY.stopAnimation();
          // An interrupted entry fade must not leave the toast faint.
          opacity.setValue(1);
        },
        onPanResponderMove: (_, gesture) => {
          if (reduceMotion) {
            return;
          }

          translateX.setValue(gesture.dx);
          translateY.setValue(Math.min(0, gesture.dy));
        },
        onPanResponderRelease: (_, gesture) => {
          const flicked =
            (Math.abs(gesture.vx) > 0.55 && Math.abs(gesture.dx) > 24) ||
            (gesture.vy < -0.55 && gesture.dy < -24);
          const passed =
            Math.abs(gesture.dx) > 70 || gesture.dy < -50 || flicked;

          if (passed) {
            const direction: DismissDirection =
              Math.abs(gesture.dx) >= Math.abs(gesture.dy)
                ? gesture.dx >= 0
                  ? "right"
                  : "left"
                : "up";
            dismissCurrent(direction);
            return;
          }

          if (!reduceMotion) {
            const useNativeDriver = Platform.OS !== "web";
            Animated.parallel([
              Animated.spring(translateX, {
                toValue: 0,
                damping: 16,
                stiffness: 240,
                mass: 0.7,
                useNativeDriver,
              }),
              Animated.spring(translateY, {
                toValue: 0,
                damping: 16,
                stiffness: 240,
                mass: 0.7,
                useNativeDriver,
              }),
            ]).start();
          }

          scheduleHide(dragRemaining.current);
        },
        onPanResponderTerminate: () => {
          if (!reduceMotion) {
            const useNativeDriver = Platform.OS !== "web";
            Animated.parallel([
              Animated.spring(translateX, {
                toValue: 0,
                damping: 16,
                stiffness: 240,
                mass: 0.7,
                useNativeDriver,
              }),
              Animated.spring(translateY, {
                toValue: 0,
                damping: 16,
                stiffness: 240,
                mass: 0.7,
                useNativeDriver,
              }),
            ]).start();
          }

          scheduleHide(dragRemaining.current);
        },
      }),
    [
      clearHideTimer,
      dismissCurrent,
      opacity,
      reduceMotion,
      scheduleHide,
      translateX,
      translateY,
    ]
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      {!!current && (
        <Animated.View
          pointerEvents="box-none"
          accessibilityLiveRegion="polite"
          style={[styles.Wrap, { opacity }]}
        >
          <Animated.View
            {...panResponder.panHandlers}
            pointerEvents="auto"
            style={[
              styles.Toast,
              current.type === "error"
                ? styles.Error
                : current.type === "neutral"
                ? styles.Neutral
                : styles.Success,
              { transform: [{ translateX }, { translateY }] },
            ]}
          >
            <Text style={styles.Text}>{current.message}</Text>

            {!!current.action && (
              <Pressable
                onPress={pressAction}
                accessibilityRole="button"
                accessibilityLabel={current.action.label}
                hitSlop={8}
                style={({ pressed }) => [styles.ActionButton, pressed && { opacity: 0.75 }]}
              >
                <Text
                  style={[
                    styles.ActionText,
                    current.type !== "success" && styles.ActionTextNeutral,
                  ]}
                >
                  {current.action.label}
                </Text>
              </Pressable>
            )}
          </Animated.View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  Wrap: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 96,
    alignItems: "center",
  },
  Toast: {
    maxWidth: 480,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  Success: {
    backgroundColor: Colors.toastSuccess,
    borderColor: Colors.primary,
  },
  Error: {
    backgroundColor: Colors.toastError,
    borderColor: Colors.toastErrorBorder,
  },
  Neutral: {
    backgroundColor: Colors.toastNeutral,
    borderColor: Colors.toastNeutralBorder,
  },
  Text: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
    flexShrink: 1,
  },
  ActionButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surfaceBold,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  ActionText: {
    color: Colors.successBright,
    fontSize: 13,
    fontWeight: "700",
  },
  ActionTextNeutral: {
    color: Colors.toastNeutralAction,
  },
});
