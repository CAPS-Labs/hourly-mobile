import React, { useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import CodeScanner from "../../components/CodeScanner";
import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Entry">;

const DEVICE_LABEL =
  Platform.select({ ios: "iPhone", android: "Android phone", default: "This device" }) ??
  "This device";

const SIGN_IN_CODE_MESSAGE =
  "That code signs a device in. Ask an administrator for a new code.";

type EnrollConfirm = { host: string; code: string };

/**
 * The signed-out home: scan a code with the camera, or type one. A scanned
 * payload is routed by its prefix, never by probing the address (C9.2).
 */
export default function EntryScreen({ navigation }: Props) {
  const { host, connect, resolveCode, enroll } = useAuth();

  const [codeInput, setCodeInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [scanVisible, setScanVisible] = useState(false);

  const [enrollConfirm, setEnrollConfirm] = useState<EnrollConfirm | null>(null);

  const submitCode = () => {
    setError(null);
    const resolved = resolveCode(codeInput);

    if (resolved.kind === "invalid") {
      setError(resolved.message);
      return;
    }

    if (resolved.host && host && resolved.host !== host) {
      setError(`That code is for ${resolved.host}. Connect to that server first.`);
      return;
    }

    if (resolved.kind === "join") {
      setCodeInput("");
      navigation.navigate("Join", { ticket: resolved.ticket });
      return;
    }

    if (resolved.kind === "signIn") {
      setError(SIGN_IN_CODE_MESSAGE);
      return;
    }

    setCodeInput("");
    setEnrollConfirm({ host: resolved.host ?? host ?? "", code: resolved.code });
  };

  const useScannedCode = (raw: string) => {
    setError(null);
    const resolved = resolveCode(raw);

    if (resolved.kind === "invalid") {
      setError("That code isn't an Hourly code. Try the one your coordinator gave you.");
      return;
    }

    if (resolved.host && host && resolved.host !== host) {
      setError(`That code is for ${resolved.host}. Connect to that server first.`);
      return;
    }

    if (resolved.kind === "join") {
      navigation.navigate("Join", { ticket: resolved.ticket });
      return;
    }

    if (resolved.kind === "signIn") {
      setError(SIGN_IN_CODE_MESSAGE);
      return;
    }

    setEnrollConfirm({ host: resolved.host ?? host ?? "", code: resolved.code });
  };

  const confirmEnroll = () => {
    if (!enrollConfirm) {
      return;
    }

    if (enrollConfirm.host && enrollConfirm.host !== host) {
      const message = connect(enrollConfirm.host);

      if (message) {
        setError(message);
        return;
      }
    }

    enroll(enrollConfirm.code, DEVICE_LABEL, enrollConfirm.host || undefined);
    setEnrollConfirm(null);
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.TopRow}>
          <Text style={styles.HostText}>{host ?? "No server connected"}</Text>

          <Pressable
            onPress={() => navigation.navigate("Connect")}
            accessibilityRole="button"
            accessibilityLabel="Change server"
            hitSlop={8}
          >
            <Text style={styles.LinkText}>Change</Text>
          </Pressable>
        </View>

        <Text style={styles.Title}>Hourly</Text>
        <Text style={styles.Subtitle}>
          Track the hours your community actually shows up for.
        </Text>

        {!!error && (
          <View style={styles.ErrorBox}>
            <Text style={styles.ErrorText}>{error}</Text>
          </View>
        )}

        {enrollConfirm ? (
          <View style={styles.NoticeCard}>
            <Text style={styles.NoticeTitle}>Connect to {enrollConfirm.host}</Text>
            <Text style={styles.NoticeBody}>
              Only continue if your organization gave you this address. The code is single use.
            </Text>

            <Pressable
              onPress={confirmEnroll}
              accessibilityRole="button"
              accessibilityLabel={`Connect to ${enrollConfirm.host} and sign in`}
              style={({ pressed }) => [
                styles.Button,
                styles.ButtonPrimary,
                styles.NoticeButton,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ButtonText}>Connect and sign in</Text>
            </Pressable>

            <Pressable
              onPress={() => setEnrollConfirm(null)}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={({ pressed }) => [
                styles.Button,
                styles.GhostButton,
                styles.NoticeButton,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={styles.GhostButtonText}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Pressable
              onPress={() => setScanVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Scan a code"
              style={({ pressed }) => [styles.ScanButton, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.ScanButtonText}>Scan a code</Text>
            </Pressable>

            <View style={styles.DividerRow}>
              <View style={styles.DividerLine} />
              <Text style={styles.DividerText}>or</Text>
              <View style={styles.DividerLine} />
            </View>

            <Text style={styles.FieldLabel}>Code</Text>
            <TextInput
              value={codeInput}
              onChangeText={setCodeInput}
              placeholder="ABCD-EFGH-IJKL"
              placeholderTextColor="#777"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={submitCode}
              accessibilityLabel="Twelve-character code"
              style={styles.FieldInput}
            />

            <Pressable
              disabled={!codeInput.trim()}
              onPress={submitCode}
              accessibilityRole="button"
              accessibilityLabel="Continue with code"
              style={({ pressed }) => [
                styles.Button,
                styles.ButtonPrimary,
                !codeInput.trim() && styles.ButtonDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ButtonText}>Continue</Text>
            </Pressable>

            <Text style={styles.HintText}>
              If you are the only administrator of this organization, whoever installed this
              server can issue you a code.
            </Text>
          </>
        )}
      </ScrollView>

      <CodeScanner
        visible={scanVisible}
        onClose={() => setScanVisible(false)}
        onScanned={(data) => {
          setScanVisible(false);
          useScannedCode(data);
        }}
      />
    </View>
  );
}
