import React, { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import KeyboardDismissBar from "./KeyboardDismissBar";
import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";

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

/** The message shown under the typed field when the text is not a time. */
const TYPE_ERROR = "Type a time like 9:30 PM.";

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

/** Round a typed minute to the nearest step, so the wheel can show it. */
function roundToStep(minute: number): number {
  const rounded = Math.round(minute / MINUTE_STEP) * MINUTE_STEP;

  return rounded === 60 ? 60 - MINUTE_STEP : rounded;
}

/**
 * Read a typed time. Accepts "9", "9:30", "930", "9:30 pm" and "21:30".
 * An hour on its own gets minute 00. An hour of 1 to 12 with no AM or PM keeps
 * the meridiem the wheel already shows, so "9" on an evening shift stays PM.
 * Minutes are rounded to the five-minute step the wheel offers.
 */
function parseTime(input: string, fallback: Meridiem): TimeValue | null {
  const text = input.trim().toLowerCase().replace(/\s+/g, "");
  const match = /^(\d{1,4})(?::(\d{2}))?(a|am|p|pm)?$/.exec(text);
  if (!match) {
    return null;
  }

  const digits = match[1];
  const minuteText = match[2];
  const meridiemText = match[3];

  let hour: number;
  let minute: number;

  if (minuteText !== undefined) {
    if (digits.length > 2) {
      return null;
    }
    hour = Number(digits);
    minute = Number(minuteText);
  } else if (digits.length <= 2) {
    hour = Number(digits);
    minute = 0;
  } else if (digits.length === 3) {
    hour = Number(digits.slice(0, 1));
    minute = Number(digits.slice(1));
  } else {
    hour = Number(digits.slice(0, 2));
    minute = Number(digits.slice(2));
  }

  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute > 59) {
    return null;
  }

  let hour24: number;

  if (meridiemText !== undefined) {
    if (hour < 1 || hour > 12) {
      return null;
    }
    hour24 = toHour24(hour, meridiemText.startsWith("p") ? "PM" : "AM");
  } else if (hour === 0) {
    hour24 = 0;
  } else if (hour <= 12) {
    hour24 = toHour24(hour, fallback);
  } else if (hour <= 23) {
    hour24 = hour;
  } else {
    return null;
  }

  return { hour: hour24, minute: roundToStep(minute) };
}

/** Only the part of a scroll view this sheet uses. */
type Scrollable = { scrollTo: (options: { y: number; animated: boolean }) => void };
type ScrollHandle = { current: Scrollable | null };
type OffsetMap = { current: Record<number, number> };

/** Bring the chosen entry into view, so a typed time scrolls the wheel. */
function scrollToEntry(handle: ScrollHandle, offsets: OffsetMap, entry: number) {
  const y = offsets.current[entry];
  if (y === undefined) {
    return;
  }
  handle.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
}

/**
 * A time field that opens a picker. The picker is built from native views, so
 * the same sheet works in Expo Go and in the web preview, and the value it
 * hands back is always a real time. The sheet offers a wheel and a text field,
 * and both write the same selected time.
 */
export default function TimeField({ value, onChange, label }: Props) {
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState(value.hour);
  const [minute, setMinute] = useState(value.minute);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const typedFromWheel = useRef(false);

  const hourScroll = useRef<Scrollable | null>(null);
  const minuteScroll = useRef<Scrollable | null>(null);
  const hourOffsets = useRef<Record<number, number>>({});
  const minuteOffsets = useRef<Record<number, number>>({});

  const openSheet = () => {
    setHour(value.hour);
    setMinute(value.minute);
    setTyped("");
    setTypedError(null);
    typedFromWheel.current = false;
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

  /** The typed text rewrites the wheel value once it reads as a time. */
  const changeTyped = (text: string, showError: boolean) => {
    setTyped(text);
    typedFromWheel.current = false;
    const trimmed = text.trim();

    if (trimmed === "") {
      setTypedError(null);
      return;
    }

    const parsed = parseTime(trimmed, meridiem);
    if (parsed === null) {
      setTypedError(showError ? TYPE_ERROR : null);
      return;
    }

    setHour(parsed.hour);
    setMinute(parsed.minute);
    setTypedError(null);
    scrollToEntry(hourScroll, hourOffsets, hour12Of(parsed.hour));
    scrollToEntry(minuteScroll, minuteOffsets, parsed.minute);
  };

  const pickHour = (entry: number) => {
    const next = toHour24(entry, meridiem);
    setHour(next);
    typedFromWheel.current = true;
    setTyped(formatTime({ hour: next, minute }));
    setTypedError(null);
  };

  const pickMinute = (entry: number) => {
    setMinute(entry);
    typedFromWheel.current = true;
    setTyped(formatTime({ hour, minute: entry }));
    setTypedError(null);
  };

  const pickMeridiem = (entry: Meridiem) => {
    const next = toHour24(hour12, entry);
    setHour(next);
    typedFromWheel.current = true;
    setTyped(formatTime({ hour: next, minute }));
    setTypedError(null);
  };

  /** Check the typed text when the field loses focus or the keyboard closes. */
  const confirmTyped = () => {
    if (typedFromWheel.current) {
      // The wheel wrote this text, so keep its exact minute.
      typedFromWheel.current = false;
      setTypedError(null);
      return;
    }

    changeTyped(typed, true);
  };

  const sheetTime = formatTime({ hour, minute });

  return (
    <>
      <Pressable
        onPress={openSheet}
        accessibilityRole="button"
        accessibilityLabel={`${label} is ${formatTime(value)}. Opens the time picker to change it.`}
        style={({ pressed }) => [styles.Field, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.FieldText}>{formatTime(value)}</Text>
        <Text style={styles.FieldHint}>Change</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView
          style={styles.ModalRoot}
          behavior="padding"
          keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
        >
          <Pressable style={styles.Backdrop} onPress={() => setOpen(false)}>
            <Pressable style={styles.Sheet} onPress={() => undefined}>
            <ScrollView
              ref={scrollRef}
              style={styles.SheetScroll}
              contentContainerStyle={styles.SheetContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            >
            <Text style={styles.SheetTitle}>{label}</Text>
            <Text style={styles.SheetValue}>{sheetTime}</Text>

            <View style={styles.Columns}>
              <View style={styles.Column}>
                <Text style={styles.ColumnLabel}>Hour</Text>
                <ScrollView
                  ref={(node) => {
                    hourScroll.current = node as unknown as Scrollable | null;
                  }}
                  keyboardDismissMode="on-drag"
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  style={styles.ColumnList}
                >
                  {HOURS.map((entry) => (
                    <Pressable
                      key={entry}
                      onPress={() => pickHour(entry)}
                      onLayout={(event) => {
                        hourOffsets.current[entry] = event.nativeEvent.layout.y;
                      }}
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
                <ScrollView
                  ref={(node) => {
                    minuteScroll.current = node as unknown as Scrollable | null;
                  }}
                  keyboardDismissMode="on-drag"
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  style={styles.ColumnList}
                >
                  {minutes.map((entry) => (
                    <Pressable
                      key={entry}
                      onPress={() => pickMinute(entry)}
                      onLayout={(event) => {
                        minuteOffsets.current[entry] = event.nativeEvent.layout.y;
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: entry === minute }}
                      accessibilityLabel={`Set minute to ${String(entry).padStart(2, "0")}`}
                      style={({ pressed }) => [
                        styles.Option,
                        entry === minute && styles.OptionSelected,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.OptionText,
                          entry === minute && styles.OptionTextSelected,
                        ]}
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
                      onPress={() => pickMeridiem(entry)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: entry === meridiem }}
                      accessibilityLabel={
                        entry === "AM"
                          ? "Set to AM, before noon"
                          : "Set to PM, after noon"
                      }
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

            <Text style={styles.TypedLabel}>Or type a time</Text>
            <TextInput
              value={typed}
              onChangeText={(text) => changeTyped(text, false)}
              onFocus={handleInputFocus}
              onBlur={confirmTyped}
              onSubmitEditing={confirmTyped}
              placeholder={sheetTime}
              placeholderTextColor="#777"
              keyboardAppearance="dark"
              accessibilityLabel={`Type a ${label.toLowerCase()}`}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="done"
              style={[styles.TypedInput, typedError !== null && styles.TypedInputError]}
            />
            {typedError !== null && (
              <Text style={styles.TypedError} accessibilityLiveRegion="polite">
                {typedError}
              </Text>
            )}

            <Pressable
              onPress={done}
              accessibilityRole="button"
              accessibilityLabel={`Set ${label.toLowerCase()} to ${sheetTime} and close the picker`}
              style={({ pressed }) => [styles.Button, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.ButtonText}>Done</Text>
            </Pressable>

            <Pressable
              onPress={() => setOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Close the time picker without changing the time"
              style={({ pressed }) => [styles.GhostButton, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.GhostButtonText}>Cancel</Text>
            </Pressable>
            </ScrollView>
            </Pressable>
          </Pressable>
          <KeyboardDismissBar />
        </KeyboardAvoidingView>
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
  ModalRoot: {
    flex: 1,
  },
  Backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  Sheet: {
    maxHeight: "100%",
    backgroundColor: "#1b1b1b",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: "hidden",
  },
  SheetScroll: {
    flexShrink: 1,
  },
  SheetContent: {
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
  TypedLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 16,
    marginBottom: 8,
  },
  TypedInput: {
    backgroundColor: "#1f1f1f",
    borderWidth: 1,
    borderColor: "#3a3a3a",
    borderRadius: 10,
    color: Colors.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  TypedInputError: {
    borderColor: "#ff9e9e",
  },
  TypedError: {
    color: "#ff9e9e",
    fontSize: 13,
    marginTop: 8,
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
