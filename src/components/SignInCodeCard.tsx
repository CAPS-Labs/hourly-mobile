import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";

import { Colors } from "../constants/colors";
import { buildEnrollPayload, formatCode } from "../domain/codes";

/** How long the button says "Copied" before it goes back to "Copy code". */
const COPIED_MS = 2000;

type Props = {
  code: string;
  /** The person this code signs in, shown on the card so the admin can check it. */
  personName: string;
  /** The organization host for the QR payload. Without one, only the typed code is shown. */
  host?: string;
  /** One line about how long the code works. */
  meta: string;
  /** Who uses it, and what replaces it. */
  hint: string;
};

/**
 * The issued code, grouped for reading aloud, with what to do with it. When
 * the phone knows its organization host, the same code is also shown as the
 * enrollment QR (`hourly-enroll:1`) that a signed-out phone scans; the mock
 * server redeems the code and the scanned payload through the same door.
 */
export default function SignInCodeCard({ code, personName, host, meta, hint }: Props) {
  const qrHost = host?.trim() ?? "";
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped whenever the code changes or the card unmounts, so a copy that
  // finishes late cannot mark the new code as copied.
  const copyAttempt = useRef(0);

  const clearResetTimer = () => {
    if (resetTimer.current) {
      clearTimeout(resetTimer.current);
      resetTimer.current = null;
    }
  };

  // A new code is not the code that was copied, so the button starts over.
  useEffect(() => {
    copyAttempt.current += 1;
    setCopied(false);
    clearResetTimer();
    return () => {
      copyAttempt.current += 1;
      clearResetTimer();
    };
  }, [code]);

  const copyCode = async () => {
    const attempt = ++copyAttempt.current;

    try {
      const didCopy = await Clipboard.setStringAsync(formatCode(code));

      // A newer code or an unmount happened while the clipboard write ran.
      if (attempt !== copyAttempt.current) {
        return;
      }

      // Some browsers refuse clipboard access without an error. Leave the
      // label unchanged so the admin does not think the code was copied.
      if (didCopy === false) {
        return;
      }

      setCopied(true);
      clearResetTimer();
      resetTimer.current = setTimeout(() => {
        if (attempt !== copyAttempt.current) {
          return;
        }

        setCopied(false);
        resetTimer.current = null;
      }, COPIED_MS);
    } catch {
      // Clipboard is not available here. Keep the label as "Copy code".
    }
  };

  return (
    <View style={styles.Card}>
      <View style={styles.PersonPill}>
        <Text style={styles.PersonText}>Sign-in code for {personName}</Text>
      </View>

      {!!qrHost && (
        <View style={styles.QRWrap}>
          <QRCode
            value={buildEnrollPayload(code, qrHost)}
            size={168}
            backgroundColor="#ffffff"
            color="#000000"
          />
        </View>
      )}

      <View style={styles.CodeRow}>
        <Text style={styles.CodeValue}>{formatCode(code)}</Text>

        <Pressable
          onPress={() => void copyCode()}
          accessibilityRole="button"
          accessibilityLabel="Copy sign-in code"
          accessibilityLiveRegion="polite"
          style={({ pressed }) => [
            styles.CopyButton,
            copied && styles.CopyButtonDone,
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={[styles.CopyText, copied && styles.CopyTextDone]}>
            {copied ? "Copied" : "Copy code"}
          </Text>
        </Pressable>
      </View>

      {!qrHost && (
        <Text style={styles.NoHostHint}>
          Connect to an organization to show a QR code. Type the code instead.
        </Text>
      )}

      <Text style={styles.CodeMeta}>{meta}</Text>
      <Text style={styles.CodeHint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  Card: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    marginTop: 10,
    alignItems: "center",
  },
  PersonPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(143, 208, 138, 0.45)",
    backgroundColor: "rgba(143, 208, 138, 0.14)",
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  PersonText: {
    color: "#8FD08A",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  QRWrap: {
    backgroundColor: "#ffffff",
    padding: 12,
    borderRadius: 12,
  },
  CodeRow: {
    alignItems: "center",
    gap: 8,
    marginTop: 16,
  },
  CodeValue: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 2,
    textAlign: "center",
  },
  CopyButton: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    paddingHorizontal: 10,
  },
  CopyButtonDone: {
    borderColor: "rgba(143, 208, 138, 0.6)",
    backgroundColor: "rgba(143, 208, 138, 0.14)",
  },
  CopyText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  CopyTextDone: {
    color: "#8FD08A",
  },
  NoHostHint: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
    textAlign: "center",
  },
  CodeMeta: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 6,
    textAlign: "center",
  },
  CodeHint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    textAlign: "center",
  },
});
