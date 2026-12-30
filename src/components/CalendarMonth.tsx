import React, { useEffect, useMemo, useRef, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { Colors } from "../constants/colors";
import SquishyPressable from "./SquishyPressable";
import { hapticTick } from "../utils/haptics";
import {
  addMonths,
  dateKeyOf,
  isSameMonth,
  monthLabel,
  startOfMonth,
  WEEKDAY_SHORT,
} from "../domain/dates";

/** What a day's dot means: a signed-up shift, an event for all, or the goal deadline. */
export type CalendarMark = "signup" | "org" | "deadline";

/** Dot order, so a day shows every type present before any repeat. */
const MARK_ORDER: CalendarMark[] = ["signup", "org", "deadline"];

type Props = {
  /** Any day in the month to draw. */
  month: Date;
  /** The day whose number is filled in, or null when nothing is selected. */
  selectedKey: string | null;
  marksByDay: Record<string, CalendarMark[]>;
  onSelectDay: (key: string) => void;
  onChangeMonth: (month: Date) => void;
};

const DAY_PILL_SPRING = { damping: 20, stiffness: 300, mass: 0.6 };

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
 * asked for, and the screen owning it decides what that means. The selected
 * day is a pill that springs from the old day to the new one.
 */
export default function CalendarMonth({
  month,
  selectedKey,
  marksByDay,
  onSelectDay,
  onChangeMonth,
}: Props) {
  const reduceMotion = useReducedMotion();
  const cells = useMemo(() => buildCells(month), [month]);
  const todayKey = dateKeyOf(new Date());
  const viewingThisMonth = isSameMonth(month, new Date());
  const monthKey = `${month.getFullYear()}-${month.getMonth()}`;
  const rows = cells.length / 7;
  const selectedIndex = selectedKey ? cells.indexOf(selectedKey) : -1;

  const [grid, setGrid] = useState({ width: 0, height: 0 });
  const pillX = useSharedValue(0);
  const pillY = useSharedValue(0);
  const pillW = useSharedValue(0);
  const pillH = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const lastRef = useRef({
    index: -1,
    monthKey: "",
    width: 0,
    height: 0,
    placed: false,
  });

  const handleGridLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setGrid((current) =>
      Math.abs(current.width - width) < 0.5 && Math.abs(current.height - height) < 0.5
        ? current
        : { width, height }
    );
  };

  useEffect(() => {
    const previous = lastRef.current;

    if (selectedIndex < 0 || grid.width <= 0 || grid.height <= 0 || rows <= 0) {
      cancelAnimation(pillOpacity);
      pillOpacity.value = 0;
      lastRef.current = {
        index: selectedIndex,
        monthKey,
        width: grid.width,
        height: grid.height,
        placed: previous.placed && previous.monthKey === monthKey,
      };
      return;
    }

    const cellWidth = grid.width / 7;
    const cellHeight = grid.height / rows;
    const targetX = (selectedIndex % 7) * cellWidth + 2;
    const targetY = Math.floor(selectedIndex / 7) * cellHeight;
    const targetW = cellWidth - 4;
    const targetH = cellHeight;

    const sameMonth = previous.monthKey === monthKey;
    const sameSize =
      Math.abs(previous.width - grid.width) < 0.5 &&
      Math.abs(previous.height - grid.height) < 0.5;
    const snap =
      !previous.placed || !sameMonth || !sameSize || previous.index < 0 || reduceMotion;

    if (snap) {
      cancelAnimation(pillX);
      cancelAnimation(pillY);
      cancelAnimation(pillW);
      cancelAnimation(pillH);
      pillX.value = targetX;
      pillY.value = targetY;
      pillW.value = targetW;
      pillH.value = targetH;
      pillOpacity.value = 1;
    } else if (previous.index !== selectedIndex) {
      pillX.value = withSpring(targetX, DAY_PILL_SPRING);
      pillY.value = withSpring(targetY, DAY_PILL_SPRING);
      pillW.value = withSpring(targetW, DAY_PILL_SPRING);
      pillH.value = withSpring(targetH, DAY_PILL_SPRING);
      pillOpacity.value = 1;
    }

    lastRef.current = {
      index: selectedIndex,
      monthKey,
      width: grid.width,
      height: grid.height,
      placed: true,
    };
  }, [
    selectedIndex,
    monthKey,
    grid.width,
    grid.height,
    rows,
    reduceMotion,
    pillX,
    pillY,
    pillW,
    pillH,
    pillOpacity,
  ]);

  const pillStyle = useAnimatedStyle(() => ({
    width: pillW.value,
    height: pillH.value,
    opacity: pillOpacity.value,
    transform: [{ translateX: pillX.value }, { translateY: pillY.value }],
  }));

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

      <View style={styles.Grid} onLayout={handleGridLayout}>
        {selectedIndex >= 0 && grid.width > 0 && grid.height > 0 && (
          <Animated.View
            pointerEvents="none"
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.Pill, pillStyle]}
          />
        )}

        {cells.map((key, index) => {
          if (!key) {
            return <View key={`blank-${index}`} style={styles.Cell} />;
          }

          const day = Number(key.slice(-2));
          const marks = marksByDay[key] ?? [];
          const hasDeadline = marks.includes("deadline");
          const eventCount = marks.filter((mark) => mark !== "deadline").length;
          // One dot per mark type, in a fixed order, so every type that is
          // present stays visible inside the three-dot limit.
          const dotMarks = MARK_ORDER.filter((mark) => marks.includes(mark));
          const selected = key === selectedKey;
          const today = key === todayKey;

          return (
            <Pressable
              key={key}
              onPress={() => {
                if (!selected) {
                  void hapticTick();
                }
                onSelectDay(key);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Select ${new Date(
                month.getFullYear(),
                month.getMonth(),
                day
              ).toLocaleDateString(undefined, {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}, ${eventCount} ${eventCount === 1 ? "event" : "events"}${
                hasDeadline ? ", year goal deadline" : ""
              }${today ? ", today" : ""}${selected ? ", selected" : ""}`}
              accessibilityState={{ selected }}
              style={styles.Cell}
            >
              <View style={styles.Day}>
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
                  {dotMarks.map((mark, dotIndex) => (
                    <View
                      key={`${key}-${dotIndex}`}
                      style={[
                        styles.Dot,
                        mark === "signup"
                          ? styles.DotSignup
                          : mark === "deadline"
                          ? styles.DotDeadline
                          : styles.DotOrg,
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
    position: "relative",
  },
  Pill: {
    position: "absolute",
    left: 0,
    top: 0,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    zIndex: 0,
  },
  Cell: {
    width: "14.2857%",
    position: "relative",
    zIndex: 1,
  },
  Day: {
    marginHorizontal: 2,
    // Tall enough that a day is a comfortable target on a phone, not just a
    // label: 18 for the number, dots, and padding either side.
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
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
  DotDeadline: {
    backgroundColor: Colors.danger,
  },
  DotOrgSelected: {
    borderColor: Colors.text,
  },
});
