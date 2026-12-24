import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";
import SquishyPressable from "./SquishyPressable";
import { useAppState } from "../context/AppStateContext";
import { loggedAtLabel } from "../domain/dates";

/**
 * What happened to the shifts the viewer is signed up for: moved, renamed or
 * cancelled by whoever runs them. The app has no mail or push server yet, so
 * this is where the news lands, and it stays until dismissed.
 */
export default function ShiftNotices() {
  const { shiftNotices, dismissShiftNotices } = useAppState();
  // The card shows the newest few; dismissing it must not throw away the rest.
  const shown = shiftNotices.slice(0, 4);

  if (shown.length === 0) {
    return null;
  }

  return (
    <View style={styles.Card}>
      <View style={styles.Header}>
        <Text style={styles.Title}>Shift updates</Text>

        <SquishyPressable
          onPress={() => dismissShiftNotices(shown.map((notice) => notice.id))}
          accessibilityRole="button"
          accessibilityLabel="Dismiss all shift updates"
          hitSlop={10}
          pressedScale={0.92}
        >
          <Text style={styles.Dismiss}>Dismiss</Text>
        </SquishyPressable>
      </View>

      {shown.map((notice) => (
        <View key={notice.id} style={styles.Row}>
          <View style={styles.Dot} />

          <View style={styles.RowText}>
            <Text style={styles.Message}>{notice.message}</Text>
            <Text style={styles.When}>{loggedAtLabel(notice.createdAt)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  Card: {
    backgroundColor: Colors.successNotice,
    borderWidth: 1,
    borderColor: Colors.successNoticeBorder,
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
  },
  Header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  Title: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  Dismiss: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
  Row: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  Dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.success,
    marginTop: 6,
    marginRight: 10,
  },
  RowText: {
    flex: 1,
  },
  Message: {
    color: Colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  When: {
    color: Colors.secondaryText,
    fontSize: 11,
    marginTop: 3,
  },
});
