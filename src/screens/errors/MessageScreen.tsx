import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Colors } from "../../constants/colors";

type MessageScreenProps = {
  /** What cannot be shown: "Admins only", "Project unavailable", ... */
  title: string;
  /** Why, in one plain sentence. */
  message: string;
  /** The screen's own way back, when it has one. */
  back?: React.ReactNode;
};

/**
 * What a tab or a detail page falls back to when it cannot show what was asked
 * for: no permission, or the record was removed under it. Every fallback lives
 * here so they read and sit the same way, instead of being repeated screen by
 * screen.
 */
export default function MessageScreen({ title, message, back }: MessageScreenProps) {
  return (
    <View style={styles.Screen}>
      <View style={styles.Content}>
        {back}
        <Text style={styles.Title}>{title}</Text>
        <Text style={styles.Subtitle}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  Content: {
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 40,
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 22,
  },
});
