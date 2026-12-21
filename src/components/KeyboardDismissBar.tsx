import React, { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";
import { KEYBOARD_DISMISS_BAR_HEIGHT, KEYBOARD_EXTRA_INSET } from "../constants/keyboard";

/**
 * A compact bar with a small Close button that closes the keyboard. It only
 * renders while the keyboard is open, so layouts do not move when it is closed.
 */
export default function KeyboardDismissBar() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }

    setVisible(Keyboard.isVisible());

    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSubscription = Keyboard.addListener(showEvent, () => setVisible(true));
    const hideSubscription = Keyboard.addListener(hideEvent, () => setVisible(false));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.Bar}>
      <Pressable
        onPress={() => Keyboard.dismiss()}
        accessibilityRole="button"
        accessibilityLabel="Close keyboard"
        hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
        style={({ pressed }) => [styles.Button, pressed && styles.ButtonPressed]}
      >
        <Text style={styles.Label}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  Bar: {
    height: KEYBOARD_DISMISS_BAR_HEIGHT,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingHorizontal: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.08)",
    // The keyboard avoidance adds an extra gap above the keyboard; pull the
    // bar into that gap so it sits flush on the keyboard edge on iOS.
    marginBottom: Platform.OS === "ios" ? -KEYBOARD_EXTRA_INSET : 0,
  },
  Button: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ButtonPressed: {
    opacity: 0.6,
  },
  Label: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: "600",
  },
});
