import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import KeyboardDismissBar from "../../components/KeyboardDismissBar";
import { KEYBOARD_EXTRA_INSET } from "../../constants/keyboard";
import { normalizeHostInput } from "../../domain/codes";
import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { sessionDraftStore } from "../../data/sessionDraftStore";
import useScrollToFocusedInput from "../../hooks/useScrollToFocusedInput";
import useUnsavedChangesGuard from "../../hooks/useUnsavedChangesGuard";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Connect">;

/**
 * First run: the app ships with no server address, so the person types one.
 * The host is shown back and confirmed before any code or address is sent
 * (C1.2) — this step is not optional.
 */
const DRAFT_KEY = "connect";

function parseConnectDraft(value: unknown): { address: string } | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const draft = value as { address?: unknown };
  if (typeof draft.address !== "string" || draft.address.length > 300) {
    return null;
  }

  return { address: draft.address };
}

export default function ConnectScreen({ navigation }: Props) {
  const { host, connect } = useAuth();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();
  const initialAddress = host ?? "";

  const [address, setAddress] = useState(
    () => sessionDraftStore.load(DRAFT_KEY, parseConnectDraft)?.address ?? initialAddress
  );
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { allowLeave, guard } = useUnsavedChangesGuard({
    dirty: address !== initialAddress,
    title: "Unsaved server address",
    message:
      "The server address is not confirmed yet. Save a draft to keep it for this session, discard it, or stay.",
    onSaveDraft: () => {
      sessionDraftStore.save(DRAFT_KEY, { address });
      return null;
    },
    onDiscard: () => {
      sessionDraftStore.clear(DRAFT_KEY);
    },
  });

  const checkAddress = () => {
    const result = normalizeHostInput(address);

    if ("error" in result) {
      setError(result.error);
      return;
    }

    setError(null);
    setConfirming(result.host);
  };

  const confirm = () => {
    if (!confirming) {
      return;
    }

    const message = connect(confirming);

    if (message) {
      setError(message);
      return;
    }

    setConfirming(null);
    sessionDraftStore.clear(DRAFT_KEY);

    allowLeave(() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.replace("Entry");
      }
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.Screen}
      behavior="padding"
      keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
    >
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {navigation.canGoBack() && (
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Return to the previous screen"
            hitSlop={12}
            style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.BackText}>‹ Back</Text>
          </Pressable>
        )}

        {confirming ? (
          <>
            <Text style={styles.Title}>You're connecting to</Text>
            <Text style={styles.BigName}>{confirming}</Text>
            <Text style={styles.Subtitle}>
              Only continue if your organization gave you this address.
            </Text>

            {!!error && (
              <View style={styles.ErrorBox}>
                <Text style={styles.ErrorText}>{error}</Text>
              </View>
            )}

            <Pressable
              onPress={confirm}
              accessibilityRole="button"
              accessibilityLabel={`Confirm and connect to ${confirming}`}
              style={({ pressed }) => [
                styles.Button,
                styles.ButtonPrimary,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ButtonText}>Connect</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setConfirming(null);
                setError(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Return to the address field to edit it"
              style={({ pressed }) => [
                styles.Button,
                styles.GhostButton,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={styles.GhostButtonText}>Go back</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.Title}>Connect to Hourly</Text>
            <Text style={styles.Subtitle}>
              Enter the address of your organization's server.
            </Text>

            {!!error && (
              <View style={styles.ErrorBox}>
                <Text style={styles.ErrorText}>{error}</Text>
              </View>
            )}

            <Text style={styles.FieldLabel}>Server address</Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              onFocus={handleInputFocus}
              placeholder="pantry.example"
              placeholderTextColor="#777"
              keyboardAppearance="dark"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={checkAddress}
              accessibilityLabel="Enter server address"
              style={styles.FieldInput}
            />

            <Pressable
              disabled={!address.trim()}
              onPress={checkAddress}
              accessibilityRole="button"
              accessibilityLabel="Continue to server confirmation"
              style={({ pressed }) => [
                styles.Button,
                styles.ButtonPrimary,
                !address.trim() && styles.ButtonDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ButtonText}>Continue</Text>
            </Pressable>

            <Text style={styles.HintText}>Hourly only connects over HTTPS.</Text>
          </>
        )}
      </ScrollView>
      <KeyboardDismissBar />
      {guard}
    </KeyboardAvoidingView>
  );
}
