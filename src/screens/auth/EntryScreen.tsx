import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import TopFadeScrollView from "../../components/TopFadeScrollView";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import CodeScanner from "../../components/CodeScanner";
import GlowInput from "../../components/GlowInput";
import KeyboardDismissBar from "../../components/KeyboardDismissBar";
import MorphButton from "../../components/MorphButton";
import SquishyPressable from "../../components/SquishyPressable";
import { Colors } from "../../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../../constants/keyboard";
import type { JoinTicket } from "../../context/AuthContext";
import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import useScrollToFocusedInput from "../../hooks/useScrollToFocusedInput";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Entry">;

const DEVICE_LABEL =
  Platform.select({ ios: "iPhone", android: "Android phone", default: "This device" }) ??
  "This device";

/** A code that belongs to a server this phone is not connected to yet. */
type ConnectConfirm =
  | { kind: "enroll"; host: string; code: string }
  | { kind: "join"; host: string; ticket: JoinTicket };

/**
 * The signed-out home: scan a code with the camera, or type one. A scanned
 * payload is routed by its prefix, never by probing the address (C9.2), and a
 * code from another server is confirmed before the app connects to it.
 */
export default function EntryScreen({ navigation }: Props) {
  const { host, connect, resolveCode, enroll, notice, dismissNotice } = useAuth();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const [codeInput, setCodeInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [scanVisible, setScanVisible] = useState(false);

  const [confirm, setConfirm] = useState<ConnectConfirm | null>(null);
  // Redeeming writes to the phone's store, so a second tap must not land while
  // the first one is still being spent.
  const [busy, setBusy] = useState(false);

  const route = async (raw: string, fromScan: boolean) => {
    dismissNotice();
    setError(null);
    const resolved = await resolveCode(raw);

    if (resolved.kind === "invalid") {
      setError(
        fromScan
          ? "That code isn't an Hourly code. Try the one your coordinator gave you."
          : resolved.message
      );
      return;
    }

    if (resolved.kind === "join") {
      if (resolved.ticket.host && resolved.ticket.host !== host) {
        setConfirm({ kind: "join", host: resolved.ticket.host, ticket: resolved.ticket });
        return;
      }

      setCodeInput("");
      navigation.navigate("Join", { ticket: resolved.ticket });
      return;
    }

    // Both kinds of payload redeem a grant: the code names the account this
    // phone becomes, whether that is a first phone or another one. A code from
    // another server is confirmed before the app connects to it.
    setCodeInput("");
    setConfirm({ kind: "enroll", host: resolved.host ?? host ?? "", code: resolved.code });
  };

  const confirmConnect = async () => {
    if (!confirm || busy) {
      return;
    }

    if (confirm.host && confirm.host !== host) {
      const message = connect(confirm.host);

      if (message) {
        setError(message);
        return;
      }
    }

    if (confirm.kind === "enroll") {
      setBusy(true);

      let message: string | null;

      try {
        message = await enroll(confirm.code, DEVICE_LABEL, confirm.host || undefined);
      } catch {
        // A failed write must not leave the button stuck on "Signing in".
        message = "Could not finish signing in. Try again.";
      }

      if (message) {
        setBusy(false);
        setError(message);
        setConfirm(null);
        return;
      }
    } else {
      navigation.navigate("Join", { ticket: confirm.ticket });
    }

    setConfirm(null);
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
        <View style={styles.TopRow}>
          <Text style={styles.HostText}>{host ?? "No server connected"}</Text>

          <Pressable
            onPress={() => navigation.navigate("Connect")}
            accessibilityRole="button"
            accessibilityLabel="Change the server address"
            hitSlop={8}
          >
            <Text style={styles.LinkText}>Change</Text>
          </Pressable>
        </View>

        <Text style={styles.Title}>Get started</Text>
        <Text style={styles.Subtitle}>Sign in with your code, or scan one.</Text>

        {!!notice && (
          <View style={styles.NoticeCard}>
            <Text style={styles.NoticeTitle}>Request denied</Text>
            <Text style={styles.NoticeBody}>{notice}</Text>
          </View>
        )}

        {!!error && (
          <View style={styles.ErrorBox}>
            <Text style={styles.ErrorText}>{error}</Text>
          </View>
        )}

        {confirm ? (
          <View style={styles.NoticeCard}>
            <Text style={styles.NoticeTitle}>
              {confirm.host ? `Connect to ${confirm.host}` : "Use this code"}
            </Text>
            <Text style={styles.NoticeBody}>
              {confirm.kind === "enroll"
                ? "Only continue if your organization gave you this code."
                : "Only continue if your organization gave you this ticket."}
            </Text>

            <MorphButton
              disabled={busy}
              onPress={confirmConnect}
              label={
                busy
                  ? "Signing in…"
                  : confirm.kind === "enroll"
                  ? "Connect and sign in"
                  : "Connect and join"
              }
              accessibilityRole="button"
              accessibilityLabel={
                confirm.host ? `Connect to ${confirm.host} and continue` : "Continue to sign in"
              }
              style={[styles.Button, styles.ButtonPrimary, styles.NoticeButton, busy && styles.ButtonDisabled]}
              textStyle={styles.ButtonText}
              morphWidth={false}
            />

            <SquishyPressable
              onPress={() => setConfirm(null)}
              accessibilityRole="button"
              accessibilityLabel="Cancel server connection"
              style={[styles.Button, styles.GhostButton, styles.NoticeButton]}
            >
              <Text style={styles.GhostButtonText}>Cancel</Text>
            </SquishyPressable>
          </View>
        ) : (
          <>
            <SquishyPressable
              onPress={() => setScanVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Open QR code scanner"
              style={styles.ScanButton}
            >
              <Text style={styles.ScanButtonText}>Scan a code</Text>
            </SquishyPressable>

            <View style={styles.DividerRow}>
              <View style={styles.DividerLine} />
              <Text style={styles.DividerText}>or</Text>
              <View style={styles.DividerLine} />
            </View>

            <Text style={styles.FieldLabel}>Code</Text>
            <GlowInput
              value={codeInput}
              onChangeText={setCodeInput}
              onFocus={handleInputFocus}
              placeholder="ABCD-EFGH-IJKL"
              placeholderTextColor={Colors.textMuted}
              keyboardAppearance="dark"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={() => void route(codeInput, false)}
              accessibilityLabel="Enter the twelve-character code"
              style={styles.FieldInput}
            />

            <SquishyPressable
              disabled={!codeInput.trim()}
              onPress={() => void route(codeInput, false)}
              accessibilityRole="button"
              accessibilityLabel="Continue with the code you entered"
              style={[
                styles.Button,
                styles.ButtonPrimary,
                !codeInput.trim() && styles.ButtonDisabled,
              ]}
            >
              <Text style={styles.ButtonText}>Continue</Text>
            </SquishyPressable>

            <Text style={styles.HintText}>
              Type the code provided to you by your administrator to register. If you need to sign
              back in, ask your administrator for a sign-in code.
            </Text>
          </>
        )}
      </TopFadeScrollView>
      <KeyboardDismissBar />

      <CodeScanner
        visible={scanVisible}
        onClose={() => setScanVisible(false)}
        onScanned={(data) => {
          setScanVisible(false);
          void route(data, true);
        }}
      />
    </KeyboardAvoidingView>
  );
}
