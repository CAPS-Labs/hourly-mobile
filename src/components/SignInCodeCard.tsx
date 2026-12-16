import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";
import { formatCode } from "../domain/codes";

type Props = {
  code: string;
  /** One line about how long the code works. */
  meta: string;
  /** Who reads it, and what replaces it. */
  hint: string;
};

/** The issued code, grouped for reading aloud, with what to do with it. */
export default function SignInCodeCard({ code, meta, hint }: Props) {
  return (
    <View style={styles.Card}>
      <Text style={styles.CodeValue}>{formatCode(code)}</Text>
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
  },
  CodeValue: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 2,
  },
  CodeMeta: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 6,
  },
  CodeHint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
});
