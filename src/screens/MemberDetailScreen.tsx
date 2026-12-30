import React, { useState } from "react";
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from "react-native";
import TopFadeFlatList from "../components/TopFadeFlatList";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import AnimatedNumber from "../components/AnimatedNumber";
import EmptyState from "../components/EmptyState";
import GlowInput from "../components/GlowInput";
import ProgressBar from "../components/ProgressBar";
import SheetModal from "../components/SheetModal";
import MorphButton from "../components/MorphButton";
import SquishyPressable from "../components/SquishyPressable";
import StatusPill from "../components/StatusPill";
import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { useAuth } from "../context/AuthContext";
import { useYearGoal } from "../context/YearGoalContext";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";
import type { EnrollmentGrant } from "../data/enrollmentGrantRepository";
import { isAdmin } from "../domain/access";
import KeyboardDismissBar from "../components/KeyboardDismissBar";
import SignInCodeCard from "../components/SignInCodeCard";
import { useToast } from "../components/Toast";
import { loggedAtLabel } from "../domain/dates";
import {
  formatGoalDate,
  formatGoalDeadline,
  formatHours,
  goalPaceHint,
} from "../domain/yearGoal";
import type { RosterStackParamList } from "../navigation/RosterStack";

type Props = NativeStackScreenProps<RosterStackParamList, "MemberDetail">;

/**
 * Soft toggle colours used by the coordinator and administrator switches. The
 * on state shows a removal action (stop coordinating, remove administrator),
 * so it stays neutral gray instead of reading as an approval in green.
 */
const TOGGLE_PALETTE = {
  idle: { background: Colors.surfaceSoft, border: Colors.borderStrong, text: Colors.text },
  active: { background: Colors.surfaceBold, border: Colors.borderMedium, text: Colors.secondaryText },
};

/** The sign-in code button does not change colour, only its label. */
const CODE_BUTTON_PALETTE = {
  idle: { background: Colors.surfaceBold, border: Colors.border, text: Colors.text },
  active: { background: Colors.surfaceBold, border: Colors.border, text: Colors.text },
};

/**
 * One volunteer from the roster: their hours by project, what they logged
 * lately, and the admin actions on them — a role change, a project to run, or
 * removal from the organization. The member id never appears on screen.
 */
export default function MemberDetailScreen({ navigation, route }: Props) {
  const {
    organization,
    members,
    hoursFor,
    projects,
    membershipsOf,
    setCoordinator,
    setMemberRole,
    removeMember,
    viewerRole,
    viewerId,
  } = useAppState();

  const { host, session, issueEnrollmentGrant } = useAuth();
  const { currentPeriod, progressFor } = useYearGoal();
  const { showToast } = useToast();
  const { handleInputFocus } = useScrollToFocusedInput();

  const [removeOpen, setRemoveOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [grant, setGrant] = useState<EnrollmentGrant | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [creatingGrant, setCreatingGrant] = useState(false);

  const closeRemove = () => {
    setRemoveOpen(false);
    setConfirmText("");
    setRemoveError(null);
  };

  const member = members.find((entry) => entry.id === route.params.userId);

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Return to the roster"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Roster</Text>
    </Pressable>
  );

  if (!isAdmin(viewerRole)) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins can manage volunteers."
        back={back}
      />
    );
  }

  if (!member) {
    return (
      <MessageScreen
        title="Volunteer unavailable"
        message="This person is no longer on the roster."
        back={back}
      />
    );
  }

  const entries = hoursFor(member.id);
  const totalHours = entries.reduce((sum, entry) => sum + entry.hours, 0);
  const goal = progressFor(member.id);
  const goalHint = goalPaceHint(goal, currentPeriod);
  const goalStatusText = goal.met
    ? goal.status === "ended"
      ? `Goal met before the period ended ${formatGoalDate(currentPeriod.endDate)}.`
      : "Goal met for this period."
    : goal.status === "upcoming"
    ? `Period starts ${formatGoalDate(currentPeriod.startDate)}.`
    : goal.status === "ended"
    ? `Short by ${formatHours(goal.shortfall)} hrs when the period ended ${formatGoalDate(
        currentPeriod.endDate
      )}.`
    : `Short by ${formatHours(goal.shortfall)} hrs · ${goalHint.text}`;
  const goalWarning = !goal.met && goal.status !== "upcoming";

  const byProject = entries.reduce<{ label: string; hours: number }[]>((rows, entry) => {
    const label =
      entry.projectName ||
      projects.find((project) => project.id === entry.projectId)?.name ||
      "Unposted project";
    const existing = rows.find((row) => row.label === label);

    if (existing) {
      existing.hours += entry.hours;
      return rows;
    }

    return [...rows, { label, hours: entry.hours }];
  }, []);

  const isCoordinator = (projectId: number) =>
    membershipsOf(member.id).some(
      (entry) => entry.projectId === projectId && entry.coordinator && entry.status === "approved"
    );

  const isSelf = member.id === viewerId;
  const canRemove = confirmText.trim().toLowerCase() === "confirm";
  const siteHost = session?.host ?? host ?? "";

  const createGrant = async () => {
    setCreatingGrant(true);
    setGrantError(null);

    try {
      const issued = await issueEnrollmentGrant({
        userId: member.id,
        displayName: member.name,
        role: member.role,
      });

      setGrant(issued);
      showToast(`Sign-in code made for ${member.name}`);
    } catch {
      setGrantError("The code couldn't be made. Try again.");
    } finally {
      setCreatingGrant(false);
    }
  };

  return (
    <View style={styles.Screen}>
      <TopFadeFlatList
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
        data={entries.slice(0, 6)}
        keyExtractor={(entry) => String(entry.id)}
        ListHeaderComponent={
          <>
        {back}

        <Text style={styles.Title}>{member.name}</Text>
        <Text style={styles.Subtitle}>
          {member.role === "admin" ? "Administrator" : "Volunteer"}
        </Text>

        <View style={styles.HoursCard}>
          <AnimatedNumber value={totalHours} style={styles.HoursValue} />
          <Text style={styles.HoursLabel}>Hours logged</Text>
        </View>

        <Text style={styles.SectionLabel}>Year goal</Text>

        <View style={styles.GoalCard}>
          <View style={styles.GoalHeader}>
            <View style={styles.GoalCountRow}>
              <AnimatedNumber value={goal.hours} style={styles.GoalHours} />
              <Text style={styles.GoalOf}>
                {" "}
                of {formatHours(goal.requiredHours)} hrs
              </Text>
            </View>

            {goal.met && <StatusPill status="goal" />}
          </View>

          <ProgressBar
            value={goal.fraction}
            style={styles.CardTrack}
            fillStyle={[styles.CardFill, goal.met && styles.GoalFillMet]}
          />

          <Text style={styles.GoalDeadline}>{formatGoalDeadline(currentPeriod)}</Text>
          <Text style={[styles.GoalStatus, goalWarning && styles.GoalStatusWarning]}>
            {goalStatusText}
          </Text>
        </View>

        <Text style={styles.SectionLabel}>Hours by project</Text>

        {byProject.length === 0 ? (
          <EmptyState
            title="No hours yet"
            message="Hours they submit will show up here, grouped by project."
          />
        ) : (
          <View style={styles.Card}>
            {byProject.map((row) => (
              <View key={row.label} style={styles.CardRowBlock}>
                <View style={styles.CardRow}>
                  <Text style={styles.CardName}>{row.label}</Text>
                  <Text style={styles.CardHours}>
                    <AnimatedNumber value={row.hours} /> hrs
                  </Text>
                </View>

                <ProgressBar
                  value={totalHours > 0 ? row.hours / totalHours : 0}
                  style={styles.CardTrack}
                  fillStyle={styles.CardFill}
                />
              </View>
            ))}
          </View>
        )}

        <Text style={styles.SectionLabel}>Recent submissions</Text>
          </>
        }
        ListEmptyComponent={
          <EmptyState
            title="No submissions yet"
            message="New hours from this volunteer will appear here."
          />
        }
        renderItem={({ item: entry }) => {
          const label =
            entry.projectName ||
            projects.find((project) => project.id === entry.projectId)?.name ||
            "Unposted project";

          return (
            <View style={styles.Card}>
              <View style={styles.CardRow}>
                <Text style={styles.CardName}>{label}</Text>
                <Text style={styles.CardHours}>{entry.hours} hrs</Text>
              </View>
              <Text style={styles.EntryMeta}>{loggedAtLabel(entry.createdAt)}</Text>
              {!!entry.notes && <Text style={styles.EntryNotes}>{entry.notes}</Text>}
            </View>
          );
        }}
        ListFooterComponent={
          <>
        <Text style={styles.SectionLabel}>Project coordinator</Text>

        <Text style={styles.SectionHint}>
          Choose which project {member.name} runs. A coordinator can edit that project, its
          opportunities and its join requests, and is added to the project if they are not in it
          already.
        </Text>

        {projects.map((project) => {
          const coordinates = isCoordinator(project.id);

          return (
            <View key={project.id} style={styles.ActionRow}>
              <Text style={styles.ActionLabel}>{project.name}</Text>

              <MorphButton
                onPress={() => setCoordinator(project.id, member.id, !coordinates)}
                label={coordinates ? "Stop coordinating" : "Make coordinator"}
                labels={["Make coordinator", "Stop coordinating"]}
                active={coordinates}
                accessibilityRole="button"
                accessibilityState={{ selected: coordinates }}
                accessibilityLabel={
                  coordinates
                    ? `Remove ${member.name} as coordinator of ${project.name}`
                    : `Set ${member.name} as coordinator of ${project.name}`
                }
                style={styles.ToggleButton}
                textStyle={styles.ToggleText}
                palette={TOGGLE_PALETTE}
                borderWidth={{ idle: 1, active: 1 }}
                pressedScale={0.94}
              />
            </View>
          );
        })}

        <Text style={styles.SectionLabel}>Sign-in code</Text>

        <Text style={styles.SectionHint}>
          {isSelf
            ? "If you are signed out, make a code and keep it somewhere safe. It signs in only your account, works once, and expires an hour after it is made."
            : `If ${member.name} is signed out, make a code and show it to them to scan or type. It signs in only their account, works once, and expires an hour after it is made.`}
        </Text>

        {!!grantError && <Text style={styles.CodeError}>{grantError}</Text>}

        {!!grant && (
          <SignInCodeCard
            code={grant.code}
            personName={member.name}
            host={siteHost}
            meta="One use only · expires an hour after it was made"
            hint={
              isSelf
                ? "Type or scan it to sign in. Making another code replaces this one."
                : `Read it aloud or let ${member.name} scan the QR code. Making another code replaces this one.`
            }
          />
        )}

        <MorphButton
          disabled={creatingGrant}
          onPress={createGrant}
          label={
            creatingGrant
              ? "Making a code…"
              : grant
              ? "Create a new code"
              : "Create sign-in code"
          }
          accessibilityRole="button"
          accessibilityLabel={
            grant
              ? `Create a new sign-in code for ${member.name}`
              : `Create a sign-in code for ${member.name}`
          }
          style={[styles.CreateCodeButton, creatingGrant && styles.CreateCodeButtonDisabled]}
          textStyle={styles.CreateCodeText}
          palette={CODE_BUTTON_PALETTE}
          borderWidth={{ idle: 1, active: 1 }}
          morphWidth={false}
        />

        {!isSelf && (
          <>
            <Text style={styles.SectionLabel}>Access</Text>

            <View style={styles.ActionRow}>
              <Text style={styles.ActionLabel}>Administrator</Text>

              <MorphButton
                onPress={() =>
                  setMemberRole(member.id, member.role === "admin" ? "member" : "admin")
                }
                label={member.role === "admin" ? "Remove administrator" : "Make administrator"}
                labels={["Make administrator", "Remove administrator"]}
                active={member.role === "admin"}
                accessibilityRole="button"
                accessibilityState={{ selected: member.role === "admin" }}
                accessibilityLabel={
                  member.role === "admin"
                    ? `Remove ${member.name} as administrator`
                    : `Make ${member.name} an administrator`
                }
                style={styles.ToggleButton}
                textStyle={styles.ToggleText}
                palette={TOGGLE_PALETTE}
                borderWidth={{ idle: 1, active: 1 }}
                pressedScale={0.94}
              />
            </View>

            <SquishyPressable
              onPress={() => setRemoveOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${member.name} from the organization`}
              style={styles.DangerRow}
            >
              <Text style={styles.DangerText}>Remove from organization</Text>
            </SquishyPressable>
          </>
        )}

        {isSelf && (
          <Text style={styles.Note}>
            This is your own record. Another administrator has to change your role or remove you
            from the organization.
          </Text>
        )}
          </>
        }
      />

      <SheetModal
        visible={removeOpen}
        onRequestClose={closeRemove}
        sheetStyle={styles.ModalRoot}
      >
        <KeyboardAvoidingView
          style={styles.ModalRoot}
          behavior="padding"
          keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
        >
          <View style={styles.ModalBackdrop}>
            <View style={styles.ModalCard}>
            <Text style={styles.ModalTitle}>Remove from organization?</Text>
            <Text style={styles.ModalBody}>
              Are you sure you want to remove {member.name} from {organization.name}? Their hours
              and project memberships go with them.
            </Text>

            <Text style={styles.ModalFieldLabel}>Type Confirm to continue</Text>
            <GlowInput
              value={confirmText}
              onChangeText={setConfirmText}
              onFocus={handleInputFocus}
              placeholder="Confirm"
              placeholderTextColor={Colors.textMuted}
              keyboardAppearance="dark"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Type 'Confirm' to enable removing this member"
              style={styles.ModalInput}
            />

            {removeError && <Text style={styles.ModalError}>{removeError}</Text>}

            <SquishyPressable
              disabled={!canRemove}
              onPress={async () => {
                const error = await removeMember(member.id);

                // Nothing was removed if the hours could not be: stay here so
                // the admin can try again, rather than going back to a roster
                // that still holds the member's hours.
                if (error) {
                  setRemoveError(error);
                  return;
                }

                closeRemove();
                navigation.goBack();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${member.name} from ${organization.name}`}
              style={[
                styles.ModalButton,
                styles.ModalDangerButton,
                !canRemove && styles.ModalButtonDisabled,
              ]}
            >
              <Text style={styles.ModalDangerText}>Remove</Text>
            </SquishyPressable>

            <SquishyPressable
              onPress={closeRemove}
              accessibilityRole="button"
              accessibilityLabel="Cancel removal and keep this member"
              style={[styles.ModalButton, styles.ModalCancelButton]}
            >
              <Text style={styles.ModalCancelText}>Cancel</Text>
            </SquishyPressable>
            </View>
          </View>
          <KeyboardDismissBar />
        </KeyboardAvoidingView>
      </SheetModal>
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
  },
  HoursCard: {
    alignSelf: "flex-start",
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingHorizontal: 22,
    paddingVertical: 14,
    marginTop: 18,
  },
  HoursValue: {
    color: Colors.text,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  HoursLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 2,
  },
  GoalCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  GoalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  GoalCountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    flexShrink: 1,
  },
  GoalHours: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
  },
  GoalOf: {
    color: Colors.secondaryText,
    fontSize: 14,
  },
  GoalFillMet: {
    backgroundColor: Colors.success,
  },
  GoalDeadline: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 10,
  },
  GoalStatus: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  GoalStatusWarning: {
    color: Colors.danger,
    fontWeight: "600",
  },
  SectionLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 28,
    marginBottom: 10,
  },
  Card: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 10,
  },
  CardRowBlock: {
    paddingVertical: 5,
  },
  CardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  CardTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceTrack,
    marginTop: 6,
    overflow: "hidden",
  },
  CardFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  CardName: {
    color: Colors.text,
    fontSize: 14,
    flexShrink: 1,
    paddingRight: 12,
  },
  CardHours: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  EntryMeta: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 6,
  },
  EntryNotes: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  ActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  ActionLabel: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "500",
    flexShrink: 1,
    paddingRight: 12,
  },
  SectionHint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  ToggleButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surfaceSoft,
    paddingVertical: 9,
    paddingHorizontal: 14,
    flexShrink: 0,
    alignSelf: "center",
  },
  ToggleText: {
    fontSize: 13,
    fontWeight: "600",
  },
  CodeError: {
    color: Colors.danger,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 10,
  },
  CreateCodeButton: {
    borderRadius: 14,
    backgroundColor: Colors.surfaceBold,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
    marginTop: 10,
  },
  CreateCodeButtonDisabled: {
    opacity: 0.5,
  },
  CreateCodeText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  ModalRoot: {
    flex: 1,
  },
  ModalBackdrop: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: Colors.backdropHeavy,
    padding: 20,
  },
  ModalCard: {
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 20,
    padding: 20,
  },
  ModalTitle: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  ModalBody: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  ModalFieldLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 18,
    marginBottom: 8,
  },
  ModalInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  ModalError: {
    color: Colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 12,
  },
  ModalButton: {
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: "center",
    marginTop: 12,
  },
  ModalDangerButton: {
    backgroundColor: Colors.dangerButtonStrong,
    marginTop: 16,
  },
  ModalButtonDisabled: {
    opacity: 0.4,
  },
  ModalCancelButton: {
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ModalDangerText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  ModalCancelText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
  DangerRow: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 6,
  },
  DangerText: {
    color: Colors.danger,
    fontSize: 14,
    fontWeight: "600",
  },
  Note: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 24,
  },
});
