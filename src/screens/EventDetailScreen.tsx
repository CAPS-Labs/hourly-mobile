import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import SubmitHoursModal from "../components/SubmitHoursModal";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { canSignUpInProject } from "../domain/access";
import { eventWhenLabel } from "../domain/dates";
import {
  eventHours,
  filledSpots,
  hasEnded,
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

  return <EventDetailBody event={event} onBack={() => navigation.goBack()} />;
}

function EventDetailBody({ event, onBack }: { event: Opportunity; onBack: () => void }) {
  const { projects, projectMemberships, viewerRole, isSignedUp, toggleOpportunitySignUp } =
    useAppState();
  const [submitVisible, setSubmitVisible] = useState(false);

  const project =
    event.projectId === null
      ? null
      : projects.find((entry) => entry.id === event.projectId) ?? null;
  const signedUp = isSignedUp(event.id);
  const ended = hasEnded(event);
  const canSignUp = project
    ? canSignUpInProject(project, projectMemberships, viewerRole)
    : false;
  const filled = filledSpots(event, signedUp);
  const left = spotsLeft(event, signedUp);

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
        </View>

        {ended && <Text style={styles.EndedNote}>This event has already happened.</Text>}

        {project && canSignUp && !ended && (
          <Pressable
            onPress={() => toggleOpportunitySignUp(event.id)}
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
        )}

        {ended && (!project || canSignUp) && (
          <Pressable
            onPress={() => setSubmitVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={`Log hours for ${event.title}`}
            style={({ pressed }) => [styles.PrimaryButton, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.PrimaryText}>Log hours for this</Text>
          </Pressable>
        )}
      </ScrollView>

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
});
