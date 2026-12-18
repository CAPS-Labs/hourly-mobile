import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";

type Props = {
  children: React.ReactNode;
};

type State = {
  hasError: boolean;
  /** Changes on retry so the native tree remounts from a clean state. */
  resetKey: number;
};

/**
 * Catches a render error anywhere below it so one broken screen cannot leave
 * the app blank. On web the button reloads the page; on native it remounts the
 * app tree inside the existing JS process.
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, resetKey: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true };
  }

  private retry = () => {
    if (Platform.OS === "web") {
      const location = (globalThis as { location?: { reload?: () => void } }).location;

      if (location?.reload) {
        location.reload();
        return;
      }
    }

    this.setState((state) => ({ hasError: false, resetKey: state.resetKey + 1 }));
  };

  render() {
    if (this.state.hasError) {
      const label = Platform.OS === "web" ? "Reload" : "Try again";

      return (
        <View style={styles.Screen}>
          <View style={styles.Card}>
            <Text style={styles.Title} accessibilityRole="header">
              Something went wrong
            </Text>
            <Text style={styles.Body}>
              An unexpected error stopped this screen. Reload the app to try again.
            </Text>

            <Pressable
              onPress={this.retry}
              accessibilityRole="button"
              accessibilityLabel={Platform.OS === "web" ? "Reload the app" : "Try again"}
              style={({ pressed }) => [styles.Button, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.ButtonText}>{label}</Text>
            </Pressable>
          </View>
        </View>
      );
    }

    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  Card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
  },
  Title: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
  },
  Body: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 10,
    marginBottom: 22,
  },
  Button: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 28,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 140,
  },
  ButtonText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
});
