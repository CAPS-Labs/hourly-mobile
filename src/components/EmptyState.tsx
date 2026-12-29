import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Colors, FontSize, Spacing } from "../constants/colors";
import SquishyPressable from "./SquishyPressable";

type EmptyStateProps = {
  /** Short line that names what is missing. */
  title: string;
  /** One friendly sentence with the next step. */
  message: string;
  /** Label for the next action, when there is one to take from here. */
  actionLabel?: string;
  /** Runs when the next-action button is pressed. */
  onAction?: () => void;
};

/**
 * The friendly placeholder shown when a list is empty or a record has no data
 * yet. It keeps the dark theme and offers the next action when one applies.
 */
export default function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.Card}>
      <Text style={styles.Title}>{title}</Text>
      <Text style={styles.Message}>{message}</Text>

      {!!actionLabel && !!onAction && (
        <SquishyPressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={styles.Action}
          pressedScale={0.94}
        >
          <Text style={styles.ActionText}>{actionLabel}</Text>
        </SquishyPressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  Card: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderFaint,
    borderRadius: 14,
    padding: Spacing.lg,
  },
  Title: {
    color: Colors.text,
    fontSize: FontSize.callout,
    fontWeight: "600",
  },
  Message: {
    color: Colors.secondaryText,
    fontSize: FontSize.label,
    lineHeight: 19,
    marginTop: Spacing.xs,
  },
  Action: {
    alignSelf: "flex-start",
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginTop: Spacing.md,
  },
  ActionText: {
    color: Colors.text,
    fontSize: FontSize.small,
    fontWeight: "600",
  },
});
