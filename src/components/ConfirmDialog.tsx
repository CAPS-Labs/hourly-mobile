import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Small dark-style confirmation dialog for permanent actions that have no
 * undo. Kept local and dependency-free instead of adding a dialog library.
 */
export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.Backdrop}>
        <View style={styles.Card}>
          <Text style={styles.Title}>{title}</Text>
          <Text style={styles.Body}>{message}</Text>

          <Pressable
            onPress={onConfirm}
            accessibilityRole="button"
            accessibilityLabel={confirmLabel}
            style={({ pressed }) => [
              styles.Button,
              destructive ? styles.DangerButton : styles.PrimaryButton,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.ConfirmText}>{confirmLabel}</Text>
          </Pressable>

          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel={cancelLabel}
            style={({ pressed }) => [styles.Button, styles.CancelButton, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.CancelText}>{cancelLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  Backdrop: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: Colors.backdropHeavy,
    padding: 20,
  },
  Card: {
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 20,
    padding: 20,
  },
  Title: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  Body: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  Button: {
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: "center",
    marginTop: 12,
  },
  PrimaryButton: {
    backgroundColor: Colors.primary,
    marginTop: 18,
  },
  DangerButton: {
    backgroundColor: Colors.dangerButtonStrong,
    marginTop: 18,
  },
  CancelButton: {
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ConfirmText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  CancelText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
});
