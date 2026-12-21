import { useCallback, useEffect, useRef } from "react";
import { Keyboard, Platform, type ScrollViewInstance, TextInput } from "react-native";

import { KEYBOARD_DISMISS_BAR_HEIGHT, KEYBOARD_EXTRA_INSET } from "../constants/keyboard";

/** Space kept between the focused field and the keyboard: the Close bar plus the extra gap. */
const FOCUSED_FIELD_OFFSET = KEYBOARD_DISMISS_BAR_HEIGHT + KEYBOARD_EXTRA_INSET;

/** The form that last received focus, so one screen never scrolls another. */
let activeForm: object | null = null;

/**
 * Scrolls the focused text field above the keyboard, keeping the Close bar and
 * the extra gap clear. It runs when a field takes focus and again once the
 * keyboard finishes appearing. No-op on web.
 */
export default function useScrollToFocusedInput() {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const ownerRef = useRef({});

  const scrollToFocusedInput = useCallback(() => {
    if (Platform.OS === "web") {
      return;
    }

    const scrollView = scrollRef.current;
    const input = TextInput.State.currentlyFocusedInput();

    if (!scrollView || !input) {
      return;
    }

    scrollView.scrollResponderScrollNativeHandleToKeyboard(input, FOCUSED_FIELD_OFFSET, true);
  }, []);

  const handleInputFocus = useCallback(() => {
    if (Platform.OS === "web") {
      return;
    }

    activeForm = ownerRef.current;

    if (Keyboard.isVisible()) {
      requestAnimationFrame(scrollToFocusedInput);
    }
  }, [scrollToFocusedInput]);

  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }

    const owner = ownerRef.current;
    const scrollIfActive = () => {
      if (activeForm === owner) {
        requestAnimationFrame(scrollToFocusedInput);
      }
    };

    const subscriptions = [
      Keyboard.addListener(
        Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
        scrollIfActive
      ),
    ];

    if (Platform.OS === "ios") {
      subscriptions.push(Keyboard.addListener("keyboardDidShow", scrollIfActive));
    }

    return () => {
      subscriptions.forEach((subscription) => subscription.remove());

      if (activeForm === owner) {
        activeForm = null;
      }
    };
  }, [scrollToFocusedInput]);

  return { scrollRef, handleInputFocus };
}
