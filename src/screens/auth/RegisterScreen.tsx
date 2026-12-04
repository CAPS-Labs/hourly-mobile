import React, { useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Register">;

const DEVICE_LABEL =
  Platform.select({ ios: "iPhone", android: "Android phone", default: "This device" }) ??
  "This device";

/**
 * Registration behind a join ticket. Three fields and no password: the name is
 * the person's own and is never prefilled (C9.4).
 */
export default function RegisterScreen({ navigation, route }: Props) {
  const { ticket } = route.params;
  const { beginRegistration } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [deviceLabel, setDeviceLabel] = useState(DEVICE_LABEL);
  const [error, setError] = useState<string | null>(null);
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
      }
    } catch {
      setError("Your account could not be created. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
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
        <TextInput
          value={firstName}
          onChangeText={setFirstName}
          placeholder="e.g. Dee"
          placeholderTextColor="#777"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={50}
          accessibilityLabel="First name"
          style={styles.FieldInput}
        />

        <Text style={styles.FieldLabel}>Last name</Text>
        <TextInput
          value={lastName}
          onChangeText={setLastName}
          placeholder="e.g. Okafor"
          placeholderTextColor="#777"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={50}
          accessibilityLabel="Last name"
          style={styles.FieldInput}
        />
        <Text style={styles.FieldHint}>
          This is the name an administrator sees on the roll, and the one that appears on your
          hours. Two people cannot register under the same name.
        </Text>

        <Text style={styles.FieldLabel}>Device name</Text>
        <TextInput
          value={deviceLabel}
          onChangeText={setDeviceLabel}
          placeholder="e.g. Pixel 8 — Dee"
          placeholderTextColor="#777"
          autoCorrect={false}
          accessibilityLabel="Device name"
          style={styles.FieldInput}
        />

        <Pressable
          disabled={!canSubmit || busy}
          onPress={submit}
          accessibilityRole="button"
          accessibilityLabel="Create account"
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonPrimary,
            (!canSubmit || busy) && styles.ButtonDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.ButtonText}>{busy ? "Creating account…" : "Create account"}</Text>
        </Pressable>

        {!canSubmit && (
          <Text style={styles.HintText}>A first name and a last name are required.</Text>
        )}

        <Text style={styles.HintText}>
          An administrator still has to approve you before the app opens.
        </Text>
      </ScrollView>
    </View>
  );
}
