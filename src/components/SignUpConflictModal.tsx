import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";
import { eventWhenLabel } from "../domain/dates";
import type { Opportunity } from "../types/models";

type Props = {
  /** The shifts already in the way, or null when there is nothing to ask. */
  conflicts: Opportunity[] | null;
  /** The shift being joined, so the question can name it. */
  joining: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Two commitments at the same time is usually a mistake, not a decision. This
 * asks once, names what is in the way, and then does what the member says — the
 * app never refuses a sign-up over it.
 */
export default function SignUpConflictModal({
  conflicts,
  joining,
  onCancel,
  onConfirm,
}: Props) {
  return (
    <Modal visible={!!conflicts} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.Backdrop}>
        <View style={styles.Card}>
          <Text style={styles.Title}>You are already busy then</Text>
          <Text style={styles.Body}>
            {`“${joining}” overlaps with ${
              (conflicts?.length ?? 0) === 1 ? "a shift" : "shifts"
            } you are already signed up for:`}
          </Text>

          {(conflicts ?? []).map((conflict) => (
            <View key={conflict.id} style={styles.Conflict}>
              <Text style={styles.ConflictTitle}>{conflict.title}</Text>
              <Text style={styles.ConflictWhen}>
                {eventWhenLabel(conflict.startsAt, conflict.endsAt)}
              </Text>
            </View>
          ))}

          <Pressable
            onPress={onConfirm}
            accessibilityRole="button"
            accessibilityLabel={`Sign up for ${joining} despite the schedule conflict`}
            style={({ pressed }) => [styles.Confirm, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.ConfirmText}>Sign up anyway</Text>
          </Pressable>

          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Cancel sign-up and keep my current schedule"
            style={({ pressed }) => [styles.Cancel, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.CancelText}>Keep my schedule</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  Backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    padding: 24,
    justifyContent: "center",
  },
  Card: {
    backgroundColor: "#1F1F1F",
    borderRadius: 20,
    padding: 20,
  },
  Title: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  Body: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 14,
  },
  Conflict: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  ConflictTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  ConflictWhen: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 3,
  },
  Confirm: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 10,
  },
  ConfirmText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  Cancel: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  CancelText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
});
