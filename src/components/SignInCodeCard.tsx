import React from "react";
import { StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import { Colors } from "../constants/colors";
import { formatCode } from "../domain/codes";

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
 * the phone knows its organization host, the same code is also shown as a QR
 * that a signed-out phone can scan.
 */
export default function SignInCodeCard({ code, personName, host, meta, hint }: Props) {
  const qrHost = host?.trim() ?? "";

  return (
    <View style={styles.Card}>
      <View style={styles.PersonPill}>
        <Text style={styles.PersonText}>Sign-in code for {personName}</Text>
      </View>

      {!!qrHost && (
        <View style={styles.QRWrap}>
          <QRCode
            value={`hourly-signin:1?code=${code}&host=${encodeURIComponent(qrHost)}`}
            size={168}
            backgroundColor="#ffffff"
            color="#000000"
          />
        </View>
      )}

      <Text style={styles.CodeValue}>{formatCode(code)}</Text>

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
  CodeValue: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 2,
    marginTop: 16,
    textAlign: "center",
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
