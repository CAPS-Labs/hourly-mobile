import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import SheetModal from "./SheetModal";
import { Colors } from "../constants/colors";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  saving?: boolean;
  error?: string | null;
  canSaveDraft?: boolean;
  onSaveDraft: () => void;
  onDiscard: () => void;
  onStay: () => void;
};

/**
 * Bottom sheet shown when a form has unsaved input and the person tries to
 * leave. Offers the three ways out: keep a draft without submitting, throw the
 * typing away, or stay on the form. Motion and haptics follow the rest of the
 * app and skip themselves when reduced motion is on.
 */
export default function UnsavedChangesModal({
  visible,
  title,
  message,
  saving = false,
  error,
  canSaveDraft = true,
  onSaveDraft,
  onDiscard,
  onStay,
}: Props) {
  return (
    <SheetModal
      visible={visible}
      onRequestClose={onStay}
      onBackdropPress={saving ? undefined : onStay}
      backdropAccessibilityLabel="Dismiss and stay on this form"
      containerStyle={styles.Backdrop}
      sheetStyle={styles.Sheet}
      sheetAccessibilityViewIsModal
    >
      <View accessibilityViewIsModal style={styles.SheetInner}>
        <Text style={styles.Title}>{title}</Text>
        <Text style={styles.Message}>{message}</Text>

        {!!error && (
          <Text style={styles.Error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}

        {canSaveDraft && (
          <Pressable
            disabled={saving}
            onPress={onSaveDraft}
            accessibilityRole="button"
            accessibilityLabel="Save draft and leave without submitting"
            accessibilityState={{ disabled: saving }}
            style={({ pressed }) => [
              styles.Button,
              styles.PrimaryButton,
              saving && styles.ButtonDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.PrimaryText}>
              {saving ? "Saving draft…" : "Save draft"}
            </Text>
          </Pressable>
        )}

        <Pressable
          disabled={saving}
          onPress={onDiscard}
          accessibilityRole="button"
          accessibilityLabel="Discard changes and leave"
          accessibilityState={{ disabled: saving }}
          style={({ pressed }) => [
            styles.Button,
            styles.DangerButton,
            saving && styles.ButtonDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.DangerText}>Discard and leave</Text>
        </Pressable>

        <Pressable
          disabled={saving}
          onPress={onStay}
          accessibilityRole="button"
          accessibilityLabel="Stay on this form"
          accessibilityState={{ disabled: saving }}
          style={({ pressed }) => [
            styles.Button,
            styles.StayButton,
            saving && styles.ButtonDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.StayText}>Stay</Text>
        </Pressable>
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  Backdrop: {
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  Sheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  SheetInner: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 32,
  },
  Title: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  Message: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  Error: {
    color: "#F0B4B4",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 12,
  },
  Button: {
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  PrimaryButton: {
    backgroundColor: Colors.primary,
    marginTop: 20,
  },
  DangerButton: {
    borderWidth: 1,
    borderColor: "rgba(240, 180, 180, 0.45)",
    backgroundColor: "rgba(142, 47, 47, 0.35)",
  },
  StayButton: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  ButtonDisabled: {
    opacity: 0.5,
  },
  PrimaryText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  DangerText: {
    color: "#F0B4B4",
    fontSize: 15,
    fontWeight: "600",
  },
  StayText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
});
