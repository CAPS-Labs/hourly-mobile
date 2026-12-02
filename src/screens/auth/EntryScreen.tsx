import React, { useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import CodeScanner from "../../components/CodeScanner";
import { isEmailShaped } from "../../domain/codes";
import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Entry">;

const DEVICE_LABEL =
  Platform.select({ ios: "iPhone", android: "Android phone", default: "This device" }) ??
  "This device";

type EnrollConfirm = { host: string; code: string };
type SignInTicket = { host: string; code: string };

/**
 * The signed-out home: one screen with three inputs (scan, code, address).
 * A scanned payload is routed by its prefix, never by probing the address
 * (C9.2).
 */
export default function EntryScreen({ navigation }: Props) {
  const { host, connect, resolveCode, enroll, beginTicketSignIn, beginAddressRequest } = useAuth();

  const [codeInput, setCodeInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [deviceLabel, setDeviceLabel] = useState(DEVICE_LABEL);
  const [error, setError] = useState<string | null>(null);

  const [scanVisible, setScanVisible] = useState(false);

  const [enrollConfirm, setEnrollConfirm] = useState<EnrollConfirm | null>(null);
  const [signInTicket, setSignInTicket] = useState<SignInTicket | null>(null);

  const deviceName = () => deviceLabel.trim() || DEVICE_LABEL;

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
      setError("That code signs a device in. Scan its link instead.");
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
      setSignInTicket({ host: resolved.host ?? host ?? "", code: resolved.code });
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

    enroll(enrollConfirm.code, deviceName(), enrollConfirm.host || undefined);
    setEnrollConfirm(null);
  };

  const submitAddress = () => {
    setError(null);

    if (!isEmailShaped(emailInput)) {
      setError("Enter the address you use with your organization.");
      return;
    }

    if (signInTicket) {
      const attempt = beginTicketSignIn({ email: emailInput, deviceLabel: deviceName() });

      if (!attempt.ok) {
        setError(attempt.message);
      }

      return;
    }

    beginAddressRequest({ email: emailInput, deviceLabel: deviceName() });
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

            {signInTicket ? (
              <View style={styles.NoticeCard}>
                <Text style={styles.NoticeTitle}>Sign-in ticket scanned</Text>
                <Text style={styles.NoticeBody}>
                  Enter the address that belongs to your membership. An administrator will let
                  this phone in.
                </Text>
              </View>
            ) : (
              <>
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

                <View style={styles.DividerRow}>
                  <View style={styles.DividerLine} />
                  <Text style={styles.DividerText}>or</Text>
                  <View style={styles.DividerLine} />
                </View>
              </>
            )}

            <Text style={styles.FieldLabel}>Email</Text>
            <TextInput
              value={emailInput}
              onChangeText={setEmailInput}
              placeholder="you@example.org"
              placeholderTextColor="#777"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              accessibilityLabel="Email address"
              style={styles.FieldInput}
            />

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
              disabled={!emailInput.trim()}
              onPress={submitAddress}
              accessibilityRole="button"
              accessibilityLabel={signInTicket ? "Continue" : "Ask to be let in"}
              style={({ pressed }) => [
                styles.Button,
                styles.ButtonPrimary,
                !emailInput.trim() && styles.ButtonDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ButtonText}>
                {signInTicket ? "Continue" : "Ask to be let in"}
              </Text>
            </Pressable>

            <Text style={styles.HintText}>
              We never send you email. Your address is only how an administrator finds your
              membership.
            </Text>
          </>
        )}

        {!enrollConfirm && (
          <Text style={styles.HintText}>
            If you are the only administrator of this organization, whoever installed this
            server can issue you a code.
          </Text>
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
