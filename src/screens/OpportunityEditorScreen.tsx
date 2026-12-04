import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";

import CalendarMonth from "../components/CalendarMonth";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { canManageProject, isAdmin } from "../domain/access";
import {
  clockLabel,
  combineDateAndTime,
  dateKeyOf,
  parseTimeInput,
  startOfMonth,
} from "../domain/dates";
import type { Opportunity } from "../types/models";

/**
 * The form is reachable from the Projects tab and from the Home calendar, so it
 * reads its parameters by hook rather than being tied to a single stack. With
 * an `eventId` it edits that event; without one it posts a new one.
 */
type EditorRoute = RouteProp<
  { OpportunityEditor: { projectId?: number; eventId?: number } },
  "OpportunityEditor"
>;

const TOMORROW = () => new Date(Date.now() + 24 * 60 * 60 * 1000);

/**
 * Form for putting something on the calendar. An admin can post an
 * organization-wide event that every member sees, or add a shift to one
 * project; a coordinator can only add shifts to the project they run.
 */
export default function OpportunityEditorScreen() {
  const {
    projects,
    opportunities,
    createOpportunity,
    updateOpportunity,
    viewerRole,
    projectMemberships,
  } = useAppState();
  const navigation = useNavigation();
  const route = useRoute<EditorRoute>();

  const editing: Opportunity | null =
    opportunities.find((entry) => entry.id === route.params?.eventId) ?? null;

  const [projectId, setProjectId] = useState<number | null>(
    editing?.projectId ?? route.params?.projectId ?? null
  );

  const project = projects.find((entry) => entry.id === projectId) ?? null;
  const organizationWide = projectId === null;
  // An existing event stays where it was posted; only a brand-new one offers
  // the full set of places it could go.
  const canChooseProject =
    !editing && isAdmin(viewerRole) && route.params?.projectId === undefined;

  const [title, setTitle] = useState(editing?.title ?? "");
  const [where, setWhere] = useState(editing?.where ?? "");
  const [spotsInput, setSpotsInput] = useState(
    editing && editing.spots > 0 ? String(editing.spots) : ""
  );
  const [dayKey, setDayKey] = useState(() =>
    dateKeyOf(editing ? editing.startsAt : TOMORROW())
  );
  const [month, setMonth] = useState(() =>
    startOfMonth(editing ? new Date(editing.startsAt) : TOMORROW())
  );
  const [startInput, setStartInput] = useState(
    editing ? clockLabel(editing.startsAt) : "9:00 AM"
  );
  const [endInput, setEndInput] = useState(editing ? clockLabel(editing.endsAt) : "11:00 AM");

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Back</Text>
    </Pressable>
  );

  const allowed =
    projectId === null
      ? isAdmin(viewerRole)
      : canManageProject(projectId, projectMemberships, viewerRole);

  if (!allowed) {
    return (
      <View style={styles.Screen}>
        <View style={styles.Content}>
          {back}
          <Text style={styles.Title}>Admins only</Text>
          <Text style={styles.Subtitle}>
            Only organization admins, or this project's coordinator, can add events to the
            calendar.
          </Text>
        </View>
      </View>
    );
  }

  if (route.params?.eventId !== undefined && !editing) {
    return (
      <View style={styles.Screen}>
        <View style={styles.Content}>
          {back}
          <Text style={styles.Title}>Event unavailable</Text>
          <Text style={styles.Subtitle}>This event is no longer on the calendar.</Text>
        </View>
      </View>
    );
  }

  if (!organizationWide && !project) {
    return (
      <View style={styles.Screen}>
        <View style={styles.Content}>
          {back}
          <Text style={styles.Title}>Project unavailable</Text>
          <Text style={styles.Subtitle}>This project no longer exists.</Text>
        </View>
      </View>
    );
  }

  const start = parseTimeInput(startInput);
  const end = parseTimeInput(endInput);
  const startsAt = start ? combineDateAndTime(dayKey, start.hour, start.minute) : null;
  const endsAt = end ? combineDateAndTime(dayKey, end.hour, end.minute) : null;
  const timesValid = !!startsAt && !!endsAt && Date.parse(endsAt) > Date.parse(startsAt);

  const spots = Number(spotsInput);
  // Someone already on the shift cannot be cut out of it by dropping the number
  // of spots below the people signed up.
  const signedUpCount = editing?.signedUpIds.length ?? 0;
  const spotsValid =
    organizationWide || (Number.isInteger(spots) && spots > 0 && spots >= signedUpCount);
  const trimmedTitle = title.trim();
  const canSave = trimmedTitle.length > 0 && timesValid && spotsValid;

  const save = () => {
    if (!canSave || !startsAt || !endsAt) {
      return;
    }

    const input = {
      projectId,
      title: trimmedTitle,
      startsAt,
      endsAt,
      where: where.trim(),
      spots: organizationWide ? 0 : spots,
    };

    if (editing) {
      updateOpportunity(editing.id, input);
    } else {
      createOpportunity(input);
    }

    navigation.goBack();
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>
          {editing ? "Edit event" : organizationWide ? "New event" : "New opportunity"}
        </Text>
        <Text style={styles.Subtitle}>
          {editing
            ? "Changes show on every member's calendar as soon as you save."
            : organizationWide
            ? "Every member of the organization sees this on their calendar."
            : `Members of ${project?.name} will see this shift and can sign up for it.`}
        </Text>

        {canChooseProject && (
          <>
            <Text style={styles.FieldLabel}>Who sees it</Text>
            <View style={styles.PillRow}>
              <Pressable
                onPress={() => setProjectId(null)}
                accessibilityRole="button"
                accessibilityLabel="Post to the whole organization"
                style={({ pressed }) => [
                  styles.Pill,
                  organizationWide && styles.PillActive,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={[styles.PillText, organizationWide && styles.PillTextActive]}>
                  Everyone
                </Text>
              </Pressable>

              {projects.map((entry) => (
                <Pressable
                  key={entry.id}
                  onPress={() => setProjectId(entry.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Post to ${entry.name}`}
                  style={({ pressed }) => [
                    styles.Pill,
                    projectId === entry.id && styles.PillActive,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text
                    style={[
                      styles.PillText,
                      projectId === entry.id && styles.PillTextActive,
                    ]}
                  >
                    {entry.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        <Text style={styles.FieldLabel}>Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={organizationWide ? "e.g. Fall Volunteer Meeting" : "e.g. Saturday Morning Shift"}
          placeholderTextColor="#777"
          autoCorrect={false}
          style={styles.FieldInput}
        />

        <Text style={styles.FieldLabel}>Date</Text>
        <View style={styles.CalendarBox}>
          <CalendarMonth
            month={month}
            selectedKey={dayKey}
            marksByDay={{}}
            onSelectDay={setDayKey}
            onChangeMonth={setMonth}
          />
        </View>

        <View style={styles.TimeRow}>
          <View style={styles.TimeField}>
            <Text style={styles.FieldLabel}>Starts</Text>
            <TextInput
              value={startInput}
              onChangeText={setStartInput}
              placeholder="9:00 AM"
              placeholderTextColor="#777"
              autoCorrect={false}
              style={styles.FieldInput}
            />
          </View>

          <View style={styles.TimeField}>
            <Text style={styles.FieldLabel}>Ends</Text>
            <TextInput
              value={endInput}
              onChangeText={setEndInput}
              placeholder="11:00 AM"
              placeholderTextColor="#777"
              autoCorrect={false}
              style={styles.FieldInput}
            />
          </View>
        </View>

        <Text style={styles.FieldLabel}>Where</Text>
        <TextInput
          value={where}
          onChangeText={setWhere}
          placeholder="Community Center Lobby"
          placeholderTextColor="#777"
          style={styles.FieldInput}
        />

        {!organizationWide && (
          <>
            <Text style={styles.FieldLabel}>Spots</Text>
            <TextInput
              value={spotsInput}
              onChangeText={setSpotsInput}
              placeholder="Number of members needed"
              placeholderTextColor="#777"
              keyboardType="numeric"
              style={styles.FieldInput}
            />
          </>
        )}

        <Pressable
          disabled={!canSave}
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel={editing ? "Save changes" : "Post event"}
          style={({ pressed }) => [
            styles.SaveButton,
            !canSave && styles.SaveButtonDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.SaveButtonText}>
            {editing ? "Save changes" : organizationWide ? "Post event" : "Create opportunity"}
          </Text>
        </Pressable>

        {!canSave && (
          <Text style={styles.Hint}>
            {!organizationWide && signedUpCount > 0 && Number.isInteger(spots) && spots < signedUpCount
              ? `${signedUpCount} ${
                  signedUpCount === 1 ? "member is" : "members are"
                } already signed up, so the spots cannot go below that.`
              : organizationWide
              ? "A title, a date and an end time after the start are required. Times read like 7:00 PM or 19:00."
              : "A title, a date, an end time after the start and a whole number of spots are required. Times read like 7:00 PM or 19:00."}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  Content: {
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 48,
  },
  BackRow: {
    alignSelf: "flex-start",
    marginBottom: 18,
  },
  BackText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 22,
  },
  FieldLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  FieldInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    marginBottom: 20,
  },
  PillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 22,
  },
  Pill: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  PillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  PillText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  PillTextActive: {
    color: Colors.text,
  },
  CalendarBox: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    paddingHorizontal: 12,
    paddingVertical: 14,
    marginBottom: 22,
  },
  TimeRow: {
    flexDirection: "row",
    gap: 12,
  },
  TimeField: {
    flex: 1,
  },
  SaveButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  SaveButtonDisabled: {
    opacity: 0.4,
  },
  SaveButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  Hint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
});
