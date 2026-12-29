import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import TopFadeScrollView from "../../components/TopFadeScrollView";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import GlowInput from "../../components/GlowInput";
import KeyboardDismissBar from "../../components/KeyboardDismissBar";
import MorphButton from "../../components/MorphButton";
import { Colors } from "../../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../../constants/keyboard";
import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { draftRepository } from "../../data/draftRepository";
import useScrollToFocusedInput from "../../hooks/useScrollToFocusedInput";
import useUnsavedChangesGuard from "../../hooks/useUnsavedChangesGuard";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Register">;

const DEVICE_LABEL =
  Platform.select({ ios: "iPhone", android: "Android phone", default: "This device" }) ??
  "This device";

type RegisterDraft = {
  firstName: string;
  lastName: string;
  deviceLabel: string;
};

/** Reads a saved registration draft, ignoring incomplete or oversized values. */
function parseRegisterDraft(value: unknown): RegisterDraft | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const draft = value as Partial<RegisterDraft>;

  if (
    typeof draft.firstName !== "string" ||
    typeof draft.lastName !== "string" ||
    typeof draft.deviceLabel !== "string" ||
    draft.firstName.length > 50 ||
    draft.lastName.length > 50 ||
    draft.deviceLabel.length > 80
  ) {
    return null;
  }

  return {
    firstName: draft.firstName,
    lastName: draft.lastName,
    deviceLabel: draft.deviceLabel,
  };
}

/**
 * Registration behind a join ticket. Three fields and no password: the name is
 * the person's own and is never prefilled (C9.4).
 */
export default function RegisterScreen({ navigation, route }: Props) {
  const { ticket } = route.params;
  const { beginRegistration } = useAuth();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [deviceLabel, setDeviceLabel] = useState(DEVICE_LABEL);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const draftKey = `register:${ticket.host}:${ticket.organization.name}`;

  useEffect(() => {
    let cancelled = false;

    draftRepository
      .load(draftKey, parseRegisterDraft)
      .then((draft) => {
        if (cancelled || !draft) {
          return;
        }

        setFirstName(draft.firstName);
        setLastName(draft.lastName);
        setDeviceLabel(draft.deviceLabel);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  const { guard } = useUnsavedChangesGuard({
    dirty:
      !submitted &&
      (firstName !== "" || lastName !== "" || deviceLabel !== DEVICE_LABEL),
    title: "Unsaved registration details",
    message:
      "Your name and device details are not submitted yet. Save a draft to keep them for later, discard them, or stay.",
    onSaveDraft: async () => {
      await draftRepository.save(draftKey, { firstName, lastName, deviceLabel });
      return null;
    },
    onDiscard: () => draftRepository.clear(draftKey),
  });
  // Creating the account writes the new member's id, so a second tap must not
  // land while the first is still being saved.
  const [busy, setBusy] = useState(false);

  const trimmedFirst = firstName.trim();
  const trimmedLast = lastName.trim();
  const canSubmit = trimmedFirst.length > 0 && trimmedLast.length > 0;

  const submit = async () => {
    if (!canSubmit || busy) {
      return;
    }

    setError(null);
    setBusy(true);

    try {
      const message = await beginRegistration({
        firstName: trimmedFirst,
        lastName: trimmedLast,
        deviceLabel: deviceLabel.trim() || DEVICE_LABEL,
      });

      if (message) {
        setError(message);
      } else {
        setSubmitted(true);
        void draftRepository.clear(draftKey).catch(() => undefined);
      }
    } catch {
      setError("Your account could not be created. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.Screen}
      behavior="padding"
      keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
    >
      <TopFadeScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Return to the previous registration screen"
          hitSlop={12}
          style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.BackText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.Title}>Register</Text>
        <Text style={styles.Subtitle}>
          {ticket.organization.name} · {ticket.host}
        </Text>

        {!!error && (
          <View style={styles.ErrorBox}>
            <Text style={styles.ErrorText}>{error}</Text>
          </View>
        )}

        <Text style={styles.FieldLabel}>First name</Text>
        <GlowInput
          value={firstName}
          onChangeText={setFirstName}
          onFocus={handleInputFocus}
          placeholder="Dee"
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={50}
          accessibilityLabel="Enter first name"
          style={styles.FieldInput}
        />

        <Text style={styles.FieldLabel}>Last name</Text>
        <GlowInput
          value={lastName}
          onChangeText={setLastName}
          onFocus={handleInputFocus}
          placeholder="Okafor"
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={50}
          accessibilityLabel="Enter last name"
          style={styles.FieldInput}
        />
        <Text style={styles.FieldHint}>This name appears on the roster and on your hours.</Text>

        <Text style={styles.FieldLabel}>Device name</Text>
        <GlowInput
          value={deviceLabel}
          onChangeText={setDeviceLabel}
          onFocus={handleInputFocus}
          placeholder="Dee's phone"
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          autoCorrect={false}
          accessibilityLabel="Enter device name"
          style={styles.FieldInput}
        />

        <MorphButton
          disabled={!canSubmit || busy}
          onPress={submit}
          label={busy ? "Creating account…" : "Create account"}
          accessibilityRole="button"
          accessibilityLabel="Create this account"
          style={[
            styles.Button,
            styles.ButtonPrimary,
            (!canSubmit || busy) && styles.ButtonDisabled,
          ]}
          textStyle={styles.ButtonText}
          morphWidth={false}
        />

        {!canSubmit && (
          <Text style={styles.HintText}>Enter a first and last name.</Text>
        )}

        <Text style={styles.HintText}>An admin must approve you before you can start.</Text>
      </TopFadeScrollView>
      <KeyboardDismissBar />
      {guard}
    </KeyboardAvoidingView>
  );
}
