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
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Colors } from "../constants/colors";
import { useAuth } from "../context/AuthContext";

/** How long a plain message stays on screen before the next one shows. */
const TOAST_MS = 3000;
/** Undo needs a moment longer to be readable and reachable. */
const ACTION_TOAST_MS = 5000;

type ToastKind = "success" | "error";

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
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<ToastMessage | null>(null);
  // The message on screen, read synchronously: a handler that calls showToast
  // after an await must not queue behind a toast that has already gone.
  const visible = useRef<ToastMessage | null>(null);
  const queued = useRef<ToastMessage[]>([]);
  const nextId = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const { session } = useAuth();
  const sessionId = session?.userId ?? null;
  const lastSessionId = useRef(sessionId);

  const advance = useCallback(() => {
    const [next, ...rest] = queued.current;
    queued.current = rest;
    visible.current = next ?? null;
    opacity.setValue(0);
    setCurrent(next ?? null);
  }, [opacity]);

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
      setCurrent(next);
    },
    [opacity]
  );

  const pressAction = useCallback(() => {
    const active = visible.current;

    if (!active?.action) {
      return;
    }

    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }

    const run = active.action.onPress;

    // Clear the current toast first so an action that shows another message
    // does not queue behind the one that was just dismissed.
    advance();
    run();
  }, [advance]);

  // An Undo belongs to the session that showed it. Signing out clears the toast
  // on screen and everything queued, so the action cannot run afterwards.
  useEffect(() => {
    if (lastSessionId.current === sessionId) {
      return;
    }

    lastSessionId.current = sessionId;

    if (sessionId === null) {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
        hideTimer.current = null;
      }

      visible.current = null;
      queued.current = [];
      opacity.setValue(0);
      setCurrent(null);
    }
  }, [opacity, sessionId]);

  useEffect(() => {
    if (!current) {
      return;
    }

    // Web ignores the native driver, so ask for it only where it exists.
    const useNativeDriver = Platform.OS !== "web";

    Animated.timing(opacity, {
      toValue: 1,
      duration: 180,
      useNativeDriver,
    }).start();

    if (Platform.OS !== "web") {
      AccessibilityInfo.announceForAccessibility(current.message);
    }

    const id = current.id;

    hideTimer.current = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver,
      }).start(() => {
        if (visible.current?.id === id) {
          advance();
        }
      });
    }, current.duration);

    return () => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
        hideTimer.current = null;
      }
    };
  }, [advance, current, opacity]);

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
          <View
            pointerEvents={current.action ? "auto" : "none"}
            style={[styles.Toast, current.type === "error" ? styles.Error : styles.Success]}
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
                <Text style={styles.ActionText}>{current.action.label}</Text>
              </Pressable>
            )}
          </View>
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
    backgroundColor: "#22301f",
    borderColor: Colors.primary,
  },
  Error: {
    backgroundColor: "#3a1f1f",
    borderColor: "#a04a4a",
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
    borderColor: "rgba(255, 255, 255, 0.18)",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  ActionText: {
    color: "#9BD89B",
    fontSize: 13,
    fontWeight: "700",
  },
});
