import React, { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";

export type TimeValue = {
  /** 0 to 23, so midnight is 0. */
  hour: number;
  /** 0 to 59. */
  minute: number;
};

type Props = {
  value: TimeValue;
  onChange: (value: TimeValue) => void;
  /** Names the field, for the screen reader and for the sheet's title. */
  label: string;
};

/** The minute column offers every five minutes; 00, 05 … 55. */
const MINUTE_STEP = 5;
const STEP_MINUTES = Array.from(
  { length: 60 / MINUTE_STEP },
  (_, index) => index * MINUTE_STEP
);
const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const MERIDIEMS = ["AM", "PM"] as const;
type Meridiem = (typeof MERIDIEMS)[number];

/** "9:30 AM" — the label the field shows and the sheet builds. */
function formatTime(value: TimeValue): string {
  const meridiem = value.hour >= 12 ? "PM" : "AM";
  const hour = value.hour % 12 === 0 ? 12 : value.hour % 12;

  return `${hour}:${String(value.minute).padStart(2, "0")} ${meridiem}`;
}

function meridiemOf(hour: number): Meridiem {
  return hour >= 12 ? "PM" : "AM";
}

function hour12Of(hour: number): number {
  return hour % 12 === 0 ? 12 : hour % 12;
}

function toHour24(hour12: number, meridiem: Meridiem): number {
  return (hour12 % 12) + (meridiem === "PM" ? 12 : 0);
}

/**
 * A time field that opens a picker instead of accepting any typed text. The
 * picker is built from native views, so the same sheet works in Expo Go and in
 * the web preview, and the value it hands back is always a real time.
 */
export default function TimeField({ value, onChange, label }: Props) {
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState(value.hour);
  const [minute, setMinute] = useState(value.minute);

  const openSheet = () => {
    setHour(value.hour);
    setMinute(value.minute);
    setOpen(true);
  };

  const done = () => {
    onChange({ hour, minute });
    setOpen(false);
  };

  const meridiem = meridiemOf(hour);
  const hour12 = hour12Of(hour);
  // A stored time can be on any minute; keep that minute selectable rather
  // than silently rounding somebody's shift.
  const minutes = Array.from(new Set([...STEP_MINUTES, value.minute])).sort(
    (left, right) => left - right
  );

  return (
    <>
      <Pressable
        onPress={openSheet}
        accessibilityRole="button"
        accessibilityLabel={`Change ${label.toLowerCase()}, currently ${formatTime(value)}`}
        style={({ pressed }) => [styles.Field, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.FieldText}>{formatTime(value)}</Text>
        <Text style={styles.FieldHint}>Change</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.Backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.Sheet} onPress={() => undefined}>
            <Text style={styles.SheetTitle}>{label}</Text>
            <Text style={styles.SheetValue}>{formatTime({ hour, minute })}</Text>

            <View style={styles.Columns}>
              <View style={styles.Column}>
                <Text style={styles.ColumnLabel}>Hour</Text>
                <ScrollView showsVerticalScrollIndicator={false} style={styles.ColumnList}>
                  {HOURS.map((entry) => (
                    <Pressable
                      key={entry}
                      onPress={() => setHour(toHour24(entry, meridiem))}
                      accessibilityRole="button"
                      accessibilityState={{ selected: entry === hour12 }}
                      accessibilityLabel={`Set hour to ${entry}`}
                      style={({ pressed }) => [
                        styles.Option,
                        entry === hour12 && styles.OptionSelected,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <Text
                        style={[styles.OptionText, entry === hour12 && styles.OptionTextSelected]}
                      >
                        {entry}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.Column}>
                <Text style={styles.ColumnLabel}>Minute</Text>
                <ScrollView showsVerticalScrollIndicator={false} style={styles.ColumnList}>
                  {minutes.map((entry) => (
                    <Pressable
                      key={entry}
                      onPress={() => setMinute(entry)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: entry === minute }}
                      accessibilityLabel={`Set minutes to ${entry}`}
                      style={({ pressed }) => [
                        styles.Option,
                        entry === minute && styles.OptionSelected,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <Text
                        style={[styles.OptionText, entry === minute && styles.OptionTextSelected]}
                      >
                        {String(entry).padStart(2, "0")}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.Column}>
                <Text style={styles.ColumnLabel}>AM/PM</Text>
                <View style={styles.ColumnList}>
                  {MERIDIEMS.map((entry) => (
                    <Pressable
                      key={entry}
                      onPress={() => setHour(toHour24(hour12, entry))}
                      accessibilityRole="button"
                      accessibilityState={{ selected: entry === meridiem }}
                      accessibilityLabel={entry === "AM" ? "Set time to AM" : "Set time to PM"}
                      style={({ pressed }) => [
                        styles.Option,
                        entry === meridiem && styles.OptionSelected,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.OptionText,
                          entry === meridiem && styles.OptionTextSelected,
                        ]}
                      >
                        {entry}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>

            <Pressable
              onPress={done}
              accessibilityRole="button"
              accessibilityLabel="Confirm selected time"
              style={({ pressed }) => [styles.Button, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.ButtonText}>Done</Text>
            </Pressable>

            <Pressable
              onPress={() => setOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel and close time picker"
              style={({ pressed }) => [styles.GhostButton, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.GhostButtonText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  Field: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#1f1f1f",
    borderWidth: 1,
    borderColor: "#3a3a3a",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  FieldText: {
    color: Colors.text,
    fontSize: 16,
  },
  FieldHint: {
    color: Colors.secondaryText,
    fontSize: 12,
  },
  Backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  Sheet: {
    backgroundColor: "#1b1b1b",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 32,
  },
  SheetTitle: {
    color: Colors.secondaryText,
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  SheetValue: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: "700",
    marginTop: 6,
  },
  Columns: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  Column: {
    flex: 1,
  },
  ColumnLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginBottom: 8,
  },
  ColumnList: {
    maxHeight: 168,
  },
  Option: {
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  OptionSelected: {
    backgroundColor: Colors.primary,
  },
  OptionText: {
    color: Colors.text,
    fontSize: 16,
  },
  OptionTextSelected: {
    fontWeight: "700",
  },
  Button: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    alignItems: "center",
    paddingVertical: 14,
    marginTop: 20,
  },
  ButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  GhostButton: {
    alignItems: "center",
    paddingVertical: 14,
    marginTop: 4,
  },
  GhostButtonText: {
    color: Colors.secondaryText,
    fontSize: 15,
  },
});
