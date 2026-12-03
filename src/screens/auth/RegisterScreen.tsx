import React, { useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { isEmailShaped } from "../../domain/codes";
import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Register">;

const DEVICE_LABEL =
  Platform.select({ ios: "iPhone", android: "Android phone", default: "This device" }) ??
  "This device";

/**
 * Registration behind a join ticket. Three fields and no password: the display
 * name is the person's own and is never prefilled (C9.4).
 */
export default function RegisterScreen({ navigation, route }: Props) {
  const { ticket } = route.params;
  const { beginRegistration } = useAuth();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [deviceLabel, setDeviceLabel] = useState(DEVICE_LABEL);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = displayName.trim();
  const canSubmit = trimmedName.length > 0 && isEmailShaped(email);

  const submit = () => {
    if (!canSubmit) {
      return;
    }

    setError(null);

    const message = beginRegistration({
      displayName: trimmedName,
      email,
      deviceLabel: deviceLabel.trim() || DEVICE_LABEL,
    });

    if (message) {
      setError(message);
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

        <Text style={styles.FieldLabel}>Display name</Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="e.g. Dee Okafor"
          placeholderTextColor="#777"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={100}
          accessibilityLabel="Display name"
          style={styles.FieldInput}
        />
        <Text style={styles.FieldHint}>
          This is the name an administrator sees on the roll, and the one that appears on your
          hours.
        </Text>

        <Text style={styles.FieldLabel}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.org"
          placeholderTextColor="#777"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          accessibilityLabel="Email address"
          style={styles.FieldInput}
        />
        <Text style={styles.FieldHint}>
          Your way back in at every door. We never send you email.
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
          disabled={!canSubmit}
          onPress={submit}
          accessibilityRole="button"
          accessibilityLabel="Create account"
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonPrimary,
            !canSubmit && styles.ButtonDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.ButtonText}>Create account</Text>
        </Pressable>

        {!canSubmit && (
          <Text style={styles.HintText}>
            A display name and an address with one @ are required.
          </Text>
        )}

        <Text style={styles.HintText}>
          An administrator still has to approve you before the app opens.
        </Text>
      </ScrollView>
    </View>
  );
}
