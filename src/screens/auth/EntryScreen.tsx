import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import CodeScanner from "../../components/CodeScanner";
import KeyboardDismissBar from "../../components/KeyboardDismissBar";
import { KEYBOARD_EXTRA_INSET } from "../../constants/keyboard";
import type { JoinTicket } from "../../context/AuthContext";
import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { sessionDraftStore } from "../../data/sessionDraftStore";
import useScrollToFocusedInput from "../../hooks/useScrollToFocusedInput";
import useUnsavedChangesGuard from "../../hooks/useUnsavedChangesGuard";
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
const DRAFT_KEY = "entry";

function parseEntryDraft(value: unknown): { codeInput: string } | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const draft = value as { codeInput?: unknown };
  if (typeof draft.codeInput !== "string" || draft.codeInput.length > 64) {
    return null;
  }

  return { codeInput: draft.codeInput };
}

export default function EntryScreen({ navigation }: Props) {
  const { host, connect, resolveCode, enroll, notice, dismissNotice } = useAuth();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const [codeInput, setCodeInput] = useState(
    () => sessionDraftStore.load(DRAFT_KEY, parseEntryDraft)?.codeInput ?? ""
  );
  const [error, setError] = useState<string | null>(null);

  const { guard } = useUnsavedChangesGuard({
    dirty: codeInput.trim().length > 0,
    title: "Unsaved sign-in code",
    message:
      "You have typed a code that is not used yet. Save a draft to keep it for this session, discard it, or stay.",
    onSaveDraft: () => {
      // Codes are credentials, so the draft stays in memory and never goes to AsyncStorage.
      sessionDraftStore.save(DRAFT_KEY, { codeInput });
      return null;
    },
    onDiscard: () => {
      sessionDraftStore.clear(DRAFT_KEY);
    },
  });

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
      sessionDraftStore.clear(DRAFT_KEY);
      navigation.navigate("Join", { ticket: resolved.ticket });
      return;
    }

    // Both kinds of payload redeem a grant: the code names the account this
    // phone becomes, whether that is a first phone or another one. A code from
    // another server is confirmed before the app connects to it.
    setCodeInput("");
    sessionDraftStore.clear(DRAFT_KEY);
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
      <ScrollView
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

            <Pressable
              disabled={busy}
              onPress={confirmConnect}
              accessibilityRole="button"
              accessibilityLabel={
                confirm.host ? `Connect to ${confirm.host} and continue` : "Continue to sign in"
              }
              style={({ pressed }) => [
                styles.Button,
                styles.ButtonPrimary,
                styles.NoticeButton,
                busy && styles.ButtonDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ButtonText}>
                {busy
                  ? "Signing in…"
                  : confirm.kind === "enroll"
                    ? "Connect and sign in"
                    : "Connect and join"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setConfirm(null)}
              accessibilityRole="button"
              accessibilityLabel="Cancel server connection"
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
              accessibilityLabel="Open QR code scanner"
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
              onFocus={handleInputFocus}
              placeholder="ABCD-EFGH-IJKL"
              placeholderTextColor="#777"
              keyboardAppearance="dark"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={() => void route(codeInput, false)}
              accessibilityLabel="Enter the twelve-character code"
              style={styles.FieldInput}
            />

            <Pressable
              disabled={!codeInput.trim()}
              onPress={() => void route(codeInput, false)}
              accessibilityRole="button"
              accessibilityLabel="Continue with the code you entered"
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
              Type the code provided to you by your administrator to register. If you need to sign
              back in, ask your administrator for a sign-in code.
            </Text>
          </>
        )}
      </ScrollView>
      <KeyboardDismissBar />
      {guard}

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
