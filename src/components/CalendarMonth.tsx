import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";
import SquishyPressable from "./SquishyPressable";
import {
  addMonths,
  dateKeyOf,
  isSameMonth,
  monthLabel,
  startOfMonth,
  WEEKDAY_SHORT,
} from "../domain/dates";

/** What a day's dot means: a shift the viewer signed up for, or an event for all. */
export type CalendarMark = "signup" | "org";

type Props = {
  /** Any day in the month to draw. */
  month: Date;
  /** The day whose number is filled in, or null when nothing is selected. */
  selectedKey: string | null;
  marksByDay: Record<string, CalendarMark[]>;
  onSelectDay: (key: string) => void;
  onChangeMonth: (month: Date) => void;
};

/** The day keys of one month, padded with nulls so the first week starts on Sunday. */
function buildCells(month: Date): (string | null)[] {
  const first = startOfMonth(month);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: first.getDay() }, () => null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(dateKeyOf(new Date(first.getFullYear(), first.getMonth(), day)));
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

/**
 * A month of days with a dot per event, and arrows to page through months.
 * Purely presentational: it reports which day was tapped and which month was
 * asked for, and the screen owning it decides what that means.
 */
export default function CalendarMonth({
  month,
  selectedKey,
  marksByDay,
  onSelectDay,
  onChangeMonth,
}: Props) {
  const cells = useMemo(() => buildCells(month), [month]);
  const todayKey = dateKeyOf(new Date());
  const viewingThisMonth = isSameMonth(month, new Date());

  return (
    <View>
      <View style={styles.Header}>
        <SquishyPressable
          onPress={() => onChangeMonth(addMonths(month, -1))}
          accessibilityRole="button"
          accessibilityLabel="Show the previous month"
          hitSlop={10}
          style={styles.Arrow}
          pressedScale={0.9}
        >
          <Text style={styles.ArrowText}>‹</Text>
        </SquishyPressable>

        <Text style={styles.MonthLabel}>{monthLabel(month)}</Text>

        <View style={styles.HeaderRight}>
          {!viewingThisMonth && (
            <SquishyPressable
              onPress={() => onChangeMonth(startOfMonth(new Date()))}
              accessibilityRole="button"
              accessibilityLabel="Return to the current month"
              style={styles.TodayPill}
              pressedScale={0.94}
            >
              <Text style={styles.TodayPillText}>Today</Text>
            </SquishyPressable>
          )}

          <SquishyPressable
            onPress={() => onChangeMonth(addMonths(month, 1))}
            accessibilityRole="button"
            accessibilityLabel="Show the next month"
            hitSlop={10}
            style={styles.Arrow}
            pressedScale={0.9}
          >
            <Text style={styles.ArrowText}>›</Text>
          </SquishyPressable>
        </View>
      </View>

      <View style={styles.WeekRow}>
        {WEEKDAY_SHORT.map((label) => (
          <View key={label} style={styles.WeekCell}>
            <Text style={styles.WeekLabel}>{label.slice(0, 1)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.Grid}>
        {cells.map((key, index) => {
          if (!key) {
            return <View key={`blank-${index}`} style={styles.Cell} />;
          }

          const day = Number(key.slice(-2));
          const marks = marksByDay[key] ?? [];
          const selected = key === selectedKey;
          const today = key === todayKey;

          return (
            <Pressable
              key={key}
              onPress={() => onSelectDay(key)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${new Date(
                month.getFullYear(),
                month.getMonth(),
                day
              ).toLocaleDateString(undefined, {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}, ${marks.length} ${marks.length === 1 ? "event" : "events"}${
                today ? ", today" : ""
              }${selected ? ", selected" : ""}`}
              accessibilityState={{ selected }}
              style={styles.Cell}
            >
              <View style={[styles.Day, selected && styles.DaySelected]}>
                <Text
                  style={[
                    styles.DayNumber,
                    today && styles.DayNumberToday,
                    selected && styles.DayNumberSelected,
                  ]}
                >
                  {day}
                </Text>

                <View style={styles.Dots}>
                  {marks.slice(0, 3).map((mark, dotIndex) => (
                    <View
                      key={`${key}-${dotIndex}`}
                      style={[
                        styles.Dot,
                        mark === "signup" ? styles.DotSignup : styles.DotOrg,
                        selected && mark === "org" && styles.DotOrgSelected,
                      ]}
                    />
                  ))}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  Header: {
    flexDirection: "row",
    alignItems: "center",
  },
  HeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  MonthLabel: {
    flex: 1,
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  Arrow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  ArrowText: {
    color: Colors.secondaryText,
    fontSize: 20,
    fontWeight: "600",
    lineHeight: 22,
  },
  TodayPill: {
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  TodayPillText: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
  },
  WeekRow: {
    flexDirection: "row",
    marginTop: 10,
  },
  WeekCell: {
    width: "14.2857%",
    alignItems: "center",
  },
  WeekLabel: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
  },
  Grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 4,
  },
  Cell: {
    width: "14.2857%",
  },
  Day: {
    marginHorizontal: 2,
    // Tall enough that a day is a comfortable target on a phone, not just a
    // label: 18 for the number, dots, and padding either side.
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
  },
  DaySelected: {
    backgroundColor: Colors.primary,
  },
  DayNumber: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "500",
  },
  DayNumberToday: {
    color: Colors.success,
    fontWeight: "700",
  },
  DayNumberSelected: {
    color: Colors.text,
    fontWeight: "700",
  },
  Dots: {
    flexDirection: "row",
    gap: 3,
    height: 6,
    marginTop: 4,
  },
  Dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  DotSignup: {
    backgroundColor: Colors.success,
  },
  DotOrg: {
    borderWidth: 1.5,
    borderColor: Colors.calendarDot,
  },
  DotOrgSelected: {
    borderColor: Colors.text,
  },
});
