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
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Colors } from "../constants/colors";

/** How long one message stays on screen before the next one shows. */
const TOAST_MS = 3000;

type ToastKind = "success" | "error";

type ToastMessage = {
  message: string;
  type: ToastKind;
};

type ToastValue = {
  /** Shows a short confirmation or error. Messages queue, one at a time. */
  showToast: (message: string, type?: ToastKind) => void;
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
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<ToastMessage | null>(null);
  // The message on screen, read synchronously: a handler that calls showToast
  // after an await must not queue behind a toast that has already gone.
  const visible = useRef<ToastMessage | null>(null);
  const queued = useRef<ToastMessage[]>([]);
  const opacity = useRef(new Animated.Value(0)).current;

  const showToast = useCallback((message: string, type: ToastKind = "success") => {
    const next: ToastMessage = { message, type };

    if (visible.current) {
      queued.current = [...queued.current, next];
      return;
    }

    visible.current = next;
    setCurrent(next);
  }, []);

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

    const hide = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver,
      }).start(() => {
        const [next, ...rest] = queued.current;
        queued.current = rest;
        visible.current = next ?? null;
        setCurrent(next ?? null);
      });
    }, TOAST_MS);

    return () => clearTimeout(hide);
  }, [current, opacity]);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      {!!current && (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.Wrap, { opacity }]}
        >
          <View style={[styles.Toast, current.type === "error" ? styles.Error : styles.Success]}>
            <Text style={styles.Text}>{current.message}</Text>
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
  Text: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
});
