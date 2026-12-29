import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import CalendarMonth, { CalendarMark } from "./CalendarMonth";
import SquishyPressable from "./SquishyPressable";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import { formatGoalDeadline } from "../domain/yearGoal";
import {
  clockLabel,
  dateKeyOf,
  dayHeading,
  dayOfMonthLabel,
  isSameMonth,
  startOfMonth,
  weekdayShortLabel,
} from "../domain/dates";
import { byStart, filledSpots, hasEnded } from "../domain/events";
import type { HomeStackParamList } from "../navigation/HomeStack";
import type { Opportunity } from "../types/models";

type Props = {
  /** What this calendar is allowed to show; the screens pick the source. */
  events: Opportunity[];
  /** An admin sees the organization's numbers on each row. */
  scope: "member" | "admin";
  /** Present for admins: opens the event form. */
  onCreateEvent?: () => void;
};

/**
 * The home calendar card: a month at a glance, then the selected day's events.
 * A member's list is their own sign-ups plus organization-wide events; an
 * admin's is every event in the organization.
 */
export default function HomeCalendar({ events, scope, onCreateEvent }: Props) {
  const { projects, isSignedUp, viewerId } = useAppState();
  const { currentPeriod } = useYearGoal();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();

  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selectedKey, setSelectedKey] = useState(() => dateKeyOf(new Date()));

  const ordered = useMemo(() => [...events].sort(byStart), [events]);

  const marksByDay = useMemo(() => {
    const marks: Record<string, CalendarMark[]> = {};

    ordered.forEach((event) => {
      const key = dateKeyOf(event.startsAt);
      const mark: CalendarMark = event.projectId === null ? "org" : "signup";
      marks[key] = [...(marks[key] ?? []), mark];
    });

    // Members see the goal deadline marked on the period's last day. The admin
    // Home has no goal content; admins see goal info on the Roster tab.
    if (scope === "member") {
      // Append rather than prepend so the deadline never pushes an existing
      // mark type out of the three dots the calendar can show.
      marks[currentPeriod.endDate] = [
        ...(marks[currentPeriod.endDate] ?? []),
        "deadline",
      ];
    }

    return marks;
  }, [currentPeriod.endDate, ordered, scope]);

  const isDeadlineDay = scope === "member" && selectedKey === currentPeriod.endDate;
  const dayEvents = ordered.filter((event) => dateKeyOf(event.startsAt) === selectedKey);
  const upcoming = ordered.filter((event) => !hasEnded(event)).slice(0, 3);

  const changeMonth = (next: Date) => {
    setMonth(next);
    // In the current month, select today: the "Today" pill promises today's
    // date, not the 1st. Elsewhere the 1st keeps the agenda on a visible day.
    const today = new Date();
    setSelectedKey(dateKeyOf(isSameMonth(next, today) ? today : next));
  };

  const renderRow = (event: Opportunity) => {
    const projectName =
      event.projectId === null
        ? null
        : projects.find((project) => project.id === event.projectId)?.name;
    const signedUp = isSignedUp(event.id);

    return (
      <Pressable
        key={event.id}
        onPress={() => navigation.navigate("EventDetail", { eventId: event.id })}
        accessibilityRole="button"
        accessibilityLabel={`Open ${event.title}, ${dayHeading(
          dateKeyOf(event.startsAt)
        )}, ${clockLabel(event.startsAt)}`}
        style={({ pressed }) => [styles.Row, pressed && { opacity: 0.8 }]}
      >
        {/* The day leads the row rather than the time, so a list that runs past
            today still reads as a calendar instead of a clock. */}
        <View style={styles.RowDay}>
          <Text style={styles.RowDayWeekday}>{weekdayShortLabel(event.startsAt)}</Text>
          <Text style={styles.RowDayNumber}>{dayOfMonthLabel(event.startsAt)}</Text>
        </View>

        <View style={styles.RowMain}>
          <Text style={styles.RowTitle} numberOfLines={1}>
            {event.title}
          </Text>
          <Text style={styles.RowMeta} numberOfLines={1}>
            {clockLabel(event.startsAt)} · {projectName ?? "Organization-wide"}
            {signedUp && <Text style={styles.YouAreIn}> · You're in</Text>}
          </Text>
        </View>

        {scope === "admin" && event.spots > 0 && (
          <Text style={styles.RowSpots}>
            {filledSpots(event, viewerId, signedUp)}/{event.spots}
          </Text>
        )}
      </Pressable>
    );
  };

  return (
    <View style={styles.Card}>
      <View style={styles.CardHeader}>
        <Text style={styles.CardTitle}>Calendar</Text>

        {onCreateEvent && (
          <SquishyPressable
            onPress={onCreateEvent}
            accessibilityRole="button"
            accessibilityLabel="Create a new event"
            style={styles.CreateButton}
            pressedScale={0.94}
          >
            <Text style={styles.CreateText}>＋ Event</Text>
          </SquishyPressable>
        )}
      </View>

      <CalendarMonth
        month={month}
        selectedKey={selectedKey}
        marksByDay={marksByDay}
        onSelectDay={setSelectedKey}
        onChangeMonth={changeMonth}
      />

      <View style={styles.Legend}>
        <View style={[styles.Dot, styles.DotSignup]} />
        <Text style={styles.LegendText}>
          {scope === "admin" ? "Project shift" : "You're signed up"}
        </Text>
        <View style={[styles.Dot, styles.DotOrg]} />
        <Text style={styles.LegendText}>Everyone</Text>
        {scope === "member" && (
          <>
            <View style={[styles.Dot, styles.DotDeadline]} />
            <Text style={styles.LegendText}>Goal deadline</Text>
          </>
        )}
      </View>

      <Text style={styles.AgendaTitle}>{dayHeading(selectedKey)}</Text>

      {isDeadlineDay && (
        <View style={styles.DeadlineRow}>
          <View style={styles.DeadlineMain}>
            <Text style={styles.DeadlineTitle}>Year goal deadline</Text>
            <Text style={styles.DeadlineMeta}>{formatGoalDeadline(currentPeriod)}</Text>
          </View>
          <Text style={styles.DeadlineTag}>Deadline</Text>
        </View>
      )}

      {dayEvents.length === 0 ? (
        !isDeadlineDay && (
          <Text style={styles.Empty}>
            {ordered.length === 0
              ? "No events on the calendar yet. New events will show up here."
              : "Nothing scheduled this day."}
          </Text>
        )
      ) : (
        dayEvents.map(renderRow)
      )}

      {dayEvents.length === 0 && upcoming.length > 0 && (
        <>
          <Text style={styles.AgendaTitle}>Up next</Text>
          {upcoming.map(renderRow)}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  Card: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 16,
    marginTop: 24,
  },
  CardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  CardTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  CreateButton: {
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  CreateText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  Legend: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  LegendText: {
    color: Colors.secondaryText,
    fontSize: 11,
    marginRight: 10,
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
    borderWidth: 1,
    borderColor: Colors.secondaryText,
  },
  DotDeadline: {
    backgroundColor: Colors.danger,
  },
  DeadlineRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.dangerSoftBorder,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  DeadlineMain: {
    flex: 1,
    paddingRight: 10,
  },
  DeadlineTitle: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  DeadlineMeta: {
    color: Colors.danger,
    fontSize: 12,
    marginTop: 2,
  },
  DeadlineTag: {
    color: Colors.danger,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  AgendaTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 18,
    marginBottom: 8,
  },
  Empty: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
  },
  Row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceFaint,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  RowDay: {
    width: 42,
    alignItems: "center",
    paddingRight: 4,
  },
  RowDayWeekday: {
    color: Colors.secondaryText,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.6,
  },
  RowDayNumber: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 1,
  },
  RowMain: {
    flex: 1,
    paddingLeft: 8,
    paddingRight: 8,
  },
  RowTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  RowMeta: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 3,
  },
  YouAreIn: {
    color: Colors.success,
    fontWeight: "600",
  },
  RowSpots: {
    color: Colors.success,
    fontSize: 12,
    fontWeight: "600",
  },
});
