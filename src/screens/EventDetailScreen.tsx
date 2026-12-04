import React, { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import SignUpConflictModal from "../components/SignUpConflictModal";
import SubmitHoursModal from "../components/SubmitHoursModal";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { canManageProject, canSignUpInProject, isAdmin, memberProjects } from "../domain/access";
import { eventWhenLabel } from "../domain/dates";
import {
  attendeeNames,
  eventHours,
  filledSpots,
  hasEnded,
  overlappingSignUps,
  spotsLeft,
} from "../domain/events";
import type { HomeStackParamList } from "../navigation/HomeStack";
import type { Opportunity } from "../types/models";

type Props = NativeStackScreenProps<HomeStackParamList, "EventDetail">;

/** One calendar event in full: when, where, who can come, and what to do next. */
export default function EventDetailScreen({ navigation, route }: Props) {
  const { opportunities } = useAppState();
  const event = opportunities.find((entry) => entry.id === route.params.eventId);

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Back to home"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Home</Text>
    </Pressable>
  );

  if (!event) {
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

  return (
    <EventDetailBody
      event={event}
      onBack={() => navigation.goBack()}
      onEdit={() => navigation.navigate("OpportunityEditor", { eventId: event.id })}
    />
  );
}

function EventDetailBody({
  event,
  onBack,
  onEdit,
}: {
  event: Opportunity;
  onBack: () => void;
  onEdit: () => void;
}) {
  const {
    projects,
    projectMemberships,
    viewerRole,
    viewerId,
    isSignedUp,
    toggleOpportunitySignUp,
    cancelOpportunity,
    members,
    opportunities,
  } = useAppState();
  const [submitVisible, setSubmitVisible] = useState(false);
  const [cancelVisible, setCancelVisible] = useState(false);
  const [conflicts, setConflicts] = useState<Opportunity[] | null>(null);

  const project =
    event.projectId === null
      ? null
      : projects.find((entry) => entry.id === event.projectId) ?? null;
  const signedUp = isSignedUp(event.id);
  const ended = hasEnded(event);
  const canSignUp = project
    ? canSignUpInProject(project, projectMemberships, viewerRole)
    : false;
  // Whoever could have posted it can change or take it back down: an admin, or
  // the coordinator of the project the shift belongs to.
  const canManage = project
    ? canManageProject(project.id, projectMemberships, viewerRole)
    : isAdmin(viewerRole);
  const filled = filledSpots(event, viewerId, signedUp);
  const left = spotsLeft(event, viewerId, signedUp);
  const names = attendeeNames(event, members, viewerId, signedUp);
  // The hours form can only submit a project this member actually serves in, so
  // an admin who is not in a restricted project is not offered a prefilled dead
  // end that cannot be submitted.
  const canLogHours =
    !project ||
    memberProjects(projects, projectMemberships).some((entry) => entry.id === project.id);

  // Joining is one tap unless another shift is in the way, in which case the
  // member is asked once and then gets what they chose.
  const startSignUp = () => {
    const clashes = overlappingSignUps(event, opportunities, viewerId);

    if (clashes.length > 0) {
      setConflicts(clashes);
      return;
    }

    toggleOpportunitySignUp(event.id);
  };

  // A past event is the natural starting point for logging hours, so the form
  // opens with the project and the shift's length already filled in.
  const hourPrefill = {
    hours: eventHours(event),
    projectId: event.projectId,
    projectName: project ? "" : event.title,
    notes: project ? event.title : `Served at ${event.title}`,
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          hitSlop={12}
          style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.BackText}>‹ Home</Text>
        </Pressable>

        <Text style={styles.Kind}>{project ? project.name : "Organization-wide"}</Text>
        <Text style={styles.Title}>{event.title}</Text>

        <View style={styles.DetailCard}>
          <Text style={styles.DetailLabel}>When</Text>
          <Text style={styles.DetailValue}>
            {eventWhenLabel(event.startsAt, event.endsAt)}
          </Text>

          {!!event.where && (
            <>
              <Text style={styles.DetailLabel}>Where</Text>
              <Text style={styles.DetailValue}>{event.where}</Text>
            </>
          )}

          <Text style={styles.DetailLabel}>
            {project ? "Who's coming" : "Who can come"}
          </Text>
          <Text style={styles.DetailValue}>
            {project
              ? `${filled} of ${event.spots} spots filled${
                  left === 0 ? " · full" : ` · ${left} ${left === 1 ? "spot" : "spots"} left`
                }`
              : "Every member of the organization"}
          </Text>

          {project && (
            <Text style={styles.DetailAttendees}>
              {names.length > 0 ? names.join(", ") : "No one signed up yet"}
            </Text>
          )}
        </View>

        {ended && <Text style={styles.EndedNote}>This event has already happened.</Text>}

        {project && canSignUp && !ended && (
          left === 0 && !signedUp ? (
            <View style={styles.FullButton}>
              <Text style={styles.FullButtonText}>Full · 0 spots left</Text>
            </View>
          ) : (
            <Pressable
              onPress={() => (signedUp ? toggleOpportunitySignUp(event.id) : startSignUp())}
              accessibilityRole="button"
              accessibilityLabel={signedUp ? `Withdraw from ${event.title}` : `Sign up for ${event.title}`}
              style={({ pressed }) => [
                styles.PrimaryButton,
                signedUp && styles.PrimaryButtonActive,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={[styles.PrimaryText, signedUp && styles.PrimaryTextActive]}>
                {signedUp ? "Signed Up ✓" : "Sign Up"}
              </Text>
            </Pressable>
          )
        )}

        {ended && canLogHours && (
          <Pressable
            onPress={() => setSubmitVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={`Log hours for ${event.title}`}
            style={({ pressed }) => [styles.PrimaryButton, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.PrimaryText}>Log hours for this</Text>
          </Pressable>
        )}

        {canManage && (
          <View style={styles.ManageRow}>
            <Pressable
              onPress={onEdit}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${event.title}`}
              style={({ pressed }) => [styles.ManageButton, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.ManageButtonText}>Edit event</Text>
            </Pressable>

            <Pressable
              onPress={() => setCancelVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={`Cancel ${event.title}`}
              style={({ pressed }) => [styles.CancelButton, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.CancelButtonText}>Cancel event</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <Modal
        visible={cancelVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelVisible(false)}
      >
        <View style={styles.ModalBackdrop}>
          <View style={styles.ModalCard}>
            <Text style={styles.ModalTitle}>Cancel this event?</Text>
            <Text style={styles.ModalBody}>
              “{event.title}” comes off every member's calendar, along with any sign-ups for
              it. This cannot be undone.
            </Text>

            <Pressable
              onPress={() => {
                cancelOpportunity(event.id);
                setCancelVisible(false);
                onBack();
              }}
              accessibilityRole="button"
              accessibilityLabel="Confirm cancel event"
              style={({ pressed }) => [
                styles.ModalButton,
                styles.ModalDanger,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ModalButtonText}>Cancel event</Text>
            </Pressable>

            <Pressable
              onPress={() => setCancelVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Keep event"
              style={({ pressed }) => [
                styles.ModalButton,
                styles.ModalKeep,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ModalKeepText}>Keep event</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <SignUpConflictModal
        conflicts={conflicts}
        joining={event.title}
        onCancel={() => setConflicts(null)}
        onConfirm={() => {
          toggleOpportunitySignUp(event.id);
          setConflicts(null);
        }}
      />

      <SubmitHoursModal
        visible={submitVisible}
        onClose={() => setSubmitVisible(false)}
        initial={hourPrefill}
      />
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
    paddingBottom: 40,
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
  Kind: {
    color: "#8FD08A",
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
    marginTop: 8,
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  DetailCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 22,
  },
  DetailLabel: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 12,
  },
  DetailValue: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 4,
  },
  DetailAttendees: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  EndedNote: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 16,
  },
  PrimaryButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  PrimaryButtonActive: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  PrimaryText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  PrimaryTextActive: {
    color: Colors.secondaryText,
  },
  FullButton: {
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  FullButtonText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
  ManageRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  ManageButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: "center",
  },
  ManageButtonText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  CancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(240, 180, 180, 0.35)",
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: "center",
  },
  CancelButtonText: {
    color: "#F0B4B4",
    fontSize: 14,
    fontWeight: "600",
  },
  ModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    padding: 24,
    justifyContent: "center",
  },
  ModalCard: {
    backgroundColor: "#1F1F1F",
    borderRadius: 20,
    padding: 20,
  },
  ModalTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  ModalBody: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 18,
  },
  ModalButton: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
  },
  ModalDanger: {
    backgroundColor: "#7A2F2F",
  },
  ModalButtonText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  ModalKeep: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  ModalKeepText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
});
