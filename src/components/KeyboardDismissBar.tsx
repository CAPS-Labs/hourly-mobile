import React, { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";

/**
 * A compact bar with a thumb-sized button that closes the keyboard. It only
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
        hitSlop={8}
        style={({ pressed }) => [styles.Button, pressed && styles.ButtonPressed]}
      >
        <Text style={styles.Icon}>×</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  Bar: {
    alignItems: "flex-end",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.06)",
  },
  Button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  ButtonPressed: {
    opacity: 0.75,
  },
  Icon: {
    color: Colors.text,
    fontSize: 22,
    lineHeight: 24,
    fontWeight: "600",
  },
});
