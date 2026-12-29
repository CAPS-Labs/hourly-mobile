import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";

import CalendarMonth from "../components/CalendarMonth";
import GlowInput from "../components/GlowInput";
import KeyboardDismissBar from "../components/KeyboardDismissBar";
import TimeField from "../components/TimeField";
import type { TimeValue } from "../components/TimeField";
import SquishyPressable from "../components/SquishyPressable";
import { useToast } from "../components/Toast";
import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { draftRepository } from "../data/draftRepository";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";
import useUnsavedChangesGuard from "../hooks/useUnsavedChangesGuard";
import { canManageProject, isAdmin } from "../domain/access";
import { combineDateAndTime, dateKeyOf, startOfMonth } from "../domain/dates";
import type { Opportunity } from "../types/models";
import { hapticTick } from "../utils/haptics";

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

type OpportunityDraft = {
  projectId: number | null;
  title: string;
  where: string;
  spotsInput: string;
  dayKey: string;
  startTime: TimeValue;
  endTime: TimeValue;
};

function parseTimeValue(value: unknown): TimeValue | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const time = value as Partial<TimeValue>;

  if (
    !Number.isInteger(time.hour) ||
    !Number.isInteger(time.minute) ||
    (time.hour as number) < 0 ||
    (time.hour as number) > 23 ||
    (time.minute as number) < 0 ||
    (time.minute as number) > 59
  ) {
    return null;
  }

  return { hour: time.hour as number, minute: time.minute as number };
}

/** Reads a saved draft, ignoring anything that is not a complete event form. */
function parseOpportunityDraft(value: unknown): OpportunityDraft | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const draft = value as Partial<OpportunityDraft>;
  const startTime = parseTimeValue(draft.startTime);
  const endTime = parseTimeValue(draft.endTime);

  if (
    typeof draft.title !== "string" ||
    typeof draft.where !== "string" ||
    typeof draft.spotsInput !== "string" ||
    typeof draft.dayKey !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(draft.dayKey) ||
    draft.title.length > 200 ||
    draft.where.length > 300 ||
    draft.spotsInput.length > 6 ||
    !startTime ||
    !endTime ||
    !(draft.projectId === null || Number.isInteger(draft.projectId))
  ) {
    return null;
  }

  return {
    projectId: draft.projectId ?? null,
    title: draft.title,
    where: draft.where,
    spotsInput: draft.spotsInput,
    dayKey: draft.dayKey,
    startTime,
    endTime,
  };
}

function timeValueOf(iso: string): TimeValue {
  const date = new Date(iso);
  return { hour: date.getHours(), minute: date.getMinutes() };
}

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
    viewerId,
    viewerRole,
    projectMemberships,
  } = useAppState();
  const navigation = useNavigation();
  const route = useRoute<EditorRoute>();
  const { showToast } = useToast();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const editing: Opportunity | null =
    opportunities.find((entry) => entry.id === route.params?.eventId) ?? null;

  const initialProjectId = editing?.projectId ?? route.params?.projectId ?? null;
  const initialTitle = editing?.title ?? "";
  const initialWhere = editing?.where ?? "";
  const initialSpotsInput = editing && editing.spots > 0 ? String(editing.spots) : "";
  const initialDayKey = dateKeyOf(editing ? editing.startsAt : TOMORROW());
  const initialStartTime: TimeValue = editing
    ? timeValueOf(editing.startsAt)
    : { hour: 9, minute: 0 };
  const initialEndTime: TimeValue = editing
    ? timeValueOf(editing.endsAt)
    : { hour: 11, minute: 0 };

  const [projectId, setProjectId] = useState<number | null>(initialProjectId);

  const project = projects.find((entry) => entry.id === projectId) ?? null;
  const organizationWide = projectId === null;
  // An existing event stays where it was posted; only a brand-new one offers
  // the full set of places it could go.
  const canChooseProject =
    !editing && isAdmin(viewerRole) && route.params?.projectId === undefined;

  const [title, setTitle] = useState(initialTitle);
  const [where, setWhere] = useState(initialWhere);
  const [spotsInput, setSpotsInput] = useState(initialSpotsInput);
  const [dayKey, setDayKey] = useState(initialDayKey);
  const [month, setMonth] = useState(() =>
    startOfMonth(editing ? new Date(editing.startsAt) : TOMORROW())
  );
  const [startTime, setStartTime] = useState<TimeValue>(initialStartTime);
  const [endTime, setEndTime] = useState<TimeValue>(initialEndTime);

  const draftKey = `opportunity:${viewerId}:${
    route.params?.eventId ?? `new:${route.params?.projectId ?? "org"}`
  }`;

  useEffect(() => {
    let cancelled = false;

    draftRepository
      .load(draftKey, parseOpportunityDraft)
      .then((draft) => {
        if (cancelled || !draft) {
          return;
        }

        setProjectId(draft.projectId);
        setTitle(draft.title);
        setWhere(draft.where);
        setSpotsInput(draft.spotsInput);
        setDayKey(draft.dayKey);
        setStartTime(draft.startTime);
        setEndTime(draft.endTime);

        const [year, monthNumber, day] = draft.dayKey.split("-").map(Number);
        const restored = new Date(year, monthNumber - 1, day);
        if (!Number.isNaN(restored.getTime())) {
          setMonth(startOfMonth(restored));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  const dirty =
    projectId !== initialProjectId ||
    title !== initialTitle ||
    where !== initialWhere ||
    spotsInput !== initialSpotsInput ||
    dayKey !== initialDayKey ||
    startTime.hour !== initialStartTime.hour ||
    startTime.minute !== initialStartTime.minute ||
    endTime.hour !== initialEndTime.hour ||
    endTime.minute !== initialEndTime.minute;

  const { allowLeave, guard } = useUnsavedChangesGuard({
    dirty,
    title: "Unsaved event changes",
    message:
      "This event has changes that are not saved yet. Save a draft to keep them for later, discard them, or stay.",
    onSaveDraft: async () => {
      await draftRepository.save(draftKey, {
        projectId,
        title,
        where,
        spotsInput,
        dayKey,
        startTime,
        endTime,
      });
      return null;
    },
    onDiscard: () => draftRepository.clear(draftKey),
  });

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Return to the previous screen"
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
      <MessageScreen
        title="Admins only"
        message="Only organization admins, or this project's coordinator, can add events to the calendar."
        back={back}
      />
    );
  }

  if (route.params?.eventId !== undefined && !editing) {
    return (
      <MessageScreen
        title="Event unavailable"
        message="This event is no longer on the calendar."
        back={back}
      />
    );
  }

  if (!organizationWide && !project) {
    return (
      <MessageScreen
        title="Project unavailable"
        message="This project no longer exists."
        back={back}
      />
    );
  }

  const startsAt = combineDateAndTime(dayKey, startTime.hour, startTime.minute);
  const endsAt = combineDateAndTime(dayKey, endTime.hour, endTime.minute);
  const timesValid = Date.parse(endsAt) > Date.parse(startsAt);

  const spots = Number(spotsInput);
  // Someone already on the shift cannot be cut out of it by dropping the number
  // of spots below the people signed up.
  const signedUpCount = editing?.signedUpIds.length ?? 0;
  const spotsValid =
    organizationWide || (Number.isInteger(spots) && spots > 0 && spots >= signedUpCount);
  const trimmedTitle = title.trim();
  const canSave = trimmedTitle.length > 0 && timesValid && spotsValid;

  const save = () => {
    if (!canSave) {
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
      showToast("Event updated");
    } else {
      createOpportunity(input);
      showToast(organizationWide ? "Event posted" : "Opportunity created");
    }

    void draftRepository.clear(draftKey).catch(() => undefined);
    allowLeave(() => navigation.goBack());
  };

  return (
    <KeyboardAvoidingView
      style={styles.Screen}
      behavior="padding"
      keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
    >
      <TopFadeScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardDismissMode="on-drag"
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
              <SquishyPressable
                onPress={() => {
                  if (!organizationWide) {
                    void hapticTick();
                    setProjectId(null);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Set the opportunity audience to the whole organization"
                style={[styles.Pill, organizationWide && styles.PillActive]}
                pressedScale={0.94}
              >
                <Text style={[styles.PillText, organizationWide && styles.PillTextActive]}>
                  Everyone
                </Text>
              </SquishyPressable>

              {projects.map((entry) => (
                <SquishyPressable
                  key={entry.id}
                  onPress={() => {
                    if (projectId !== entry.id) {
                      void hapticTick();
                      setProjectId(entry.id);
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Set the opportunity audience to ${entry.name}`}
                  style={[styles.Pill, projectId === entry.id && styles.PillActive]}
                  pressedScale={0.94}
                >
                  <Text
                    style={[
                      styles.PillText,
                      projectId === entry.id && styles.PillTextActive,
                    ]}
                  >
                    {entry.name}
                  </Text>
                </SquishyPressable>
              ))}
            </View>
          </>
        )}

        <Text style={styles.FieldLabel}>Title</Text>
        <GlowInput
          value={title}
          onChangeText={setTitle}
          onFocus={handleInputFocus}
          placeholder={organizationWide ? "e.g. Fall Volunteer Meeting" : "e.g. Saturday Morning Shift"}
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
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
            <TimeField value={startTime} onChange={setStartTime} label="Start time" />
          </View>

          <View style={styles.TimeField}>
            <Text style={styles.FieldLabel}>Ends</Text>
            <TimeField value={endTime} onChange={setEndTime} label="End time" />
          </View>
        </View>

        <Text style={styles.FieldLabel}>Where</Text>
        <GlowInput
          value={where}
          onChangeText={setWhere}
          onFocus={handleInputFocus}
          placeholder="Community Center Lobby"
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          style={styles.FieldInput}
        />

        {!organizationWide && (
          <>
            <Text style={styles.FieldLabel}>Spots</Text>
            <GlowInput
              value={spotsInput}
              onChangeText={setSpotsInput}
              onFocus={handleInputFocus}
              placeholder="Number of members needed"
              placeholderTextColor={Colors.textMuted}
              keyboardAppearance="dark"
              keyboardType="numeric"
              style={styles.FieldInput}
            />
          </>
        )}

        <SquishyPressable
          disabled={!canSave}
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel={editing ? "Save changes to this opportunity" : "Publish this event"}
          style={[styles.SaveButton, !canSave && styles.SaveButtonDisabled]}
        >
          <Text style={styles.SaveButtonText}>
            {editing ? "Save changes" : organizationWide ? "Post event" : "Create opportunity"}
          </Text>
        </SquishyPressable>

        {!canSave && (
          <Text style={styles.Hint}>
            {!organizationWide && signedUpCount > 0 && Number.isInteger(spots) && spots < signedUpCount
              ? `${signedUpCount} ${
                  signedUpCount === 1 ? "member is" : "members are"
                } already signed up, so the spots cannot go below that.`
              : organizationWide
              ? "A title, a date and an end time after the start are required."
              : "A title, a date, an end time after the start and a whole number of spots are required."}
          </Text>
        )}
      </TopFadeScrollView>
      <KeyboardDismissBar />
      {guard}
    </KeyboardAvoidingView>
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
    borderColor: Colors.borderFaint,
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
    borderColor: Colors.borderBold,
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
    borderColor: Colors.borderFaint,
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
