import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import EmptyState from "../components/EmptyState";
import SignUpConflictModal from "../components/SignUpConflictModal";
import { Colors } from "../constants/colors";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import {
  canManageProject,
  canSignUpInProject,
  canViewProject,
  statusInProject,
} from "../domain/access";
import { eventWhenLabel } from "../domain/dates";
import {
  ARCHIVE_RETENTION_DAYS,
  archivedOpportunities,
  attendeeNames,
  overlappingSignUps,
  spotsLeft,
  upcomingOpportunities,
} from "../domain/events";
import type { ProjectsStackParamList } from "../navigation/ProjectsStack";
import type { Opportunity } from "../types/models";

type Props = NativeStackScreenProps<ProjectsStackParamList, "ProjectDetail">;

/**
 * One project in full: its description, admin actions, the viewer's access
 * state, and every opportunity with sign-up controls where access allows.
 * Shifts that have already happened leave the list and wait in the archive
 * below it, so an active project never grows a tail of dead cards.
 * Hidden or removed projects fall back to an unavailable screen.
 */
export default function ProjectDetailScreen({ navigation, route }: Props) {
  const {
    projects,
    opportunitiesInProject,
    isSignedUp,
    toggleOpportunitySignUp,
    projectMemberships,
    viewerRole,
    viewerId,
    members,
    opportunities: allOpportunities,
  } = useAppState();

  const [pendingSignUp, setPendingSignUp] = useState<{
    id: number;
    title: string;
    clashes: Opportunity[];
  } | null>(null);

  const project = projects.find((entry) => entry.id === route.params.projectId);

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Return to projects"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Projects</Text>
    </Pressable>
  );

  // Reached if the project was removed, or if an invite-only project is no
  // longer visible to this member.
  if (!project || !canViewProject(project, projectMemberships, viewerRole)) {
    return (
      <MessageScreen
        title="Project unavailable"
        message="This project is either no longer available or limited to members an admin has added."
        back={back}
      />
    );
  }

  const opportunities = opportunitiesInProject(project.id);
  const upcoming = upcomingOpportunities(opportunities);
  const archived = archivedOpportunities(opportunities);
  const canSignUp = canSignUpInProject(project, projectMemberships, viewerRole);
  const pending = statusInProject(project.id, projectMemberships) === "pending";
  const canManage = canManageProject(project.id, projectMemberships, viewerRole);

  // A second commitment at the same time is worth one question, never a refusal.
  const startSignUp = (opportunity: Opportunity) => {
    if (isSignedUp(opportunity.id)) {
      toggleOpportunitySignUp(opportunity.id);
      return;
    }

    const clashes = overlappingSignUps(opportunity, allOpportunities, viewerId);

    if (clashes.length > 0) {
      setPendingSignUp({ id: opportunity.id, title: opportunity.title, clashes });
      return;
    }

    toggleOpportunitySignUp(opportunity.id);
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>{project.name}</Text>
        <Text style={styles.Subtitle}>{project.description}</Text>

        {canManage && (
          <View style={styles.AdminActions}>
            <Pressable
              onPress={() =>
                navigation.navigate("OpportunityEditor", { projectId: project.id })
              }
              accessibilityRole="button"
              accessibilityLabel={`Create an opportunity for ${project.name}`}
              style={({ pressed }) => [styles.NewOpportunityButton, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.NewOpportunityText}>＋ New opportunity</Text>
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate("ProjectMembers", { projectId: project.id })}
              accessibilityRole="button"
              accessibilityLabel={`Open member management for ${project.name}`}
              style={({ pressed }) => [styles.MembersButton, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.MembersButtonText}>Members</Text>
            </Pressable>
          </View>
        )}

        {!canSignUp && (
          <View style={styles.AccessCard}>
            <Text style={styles.AccessTitle}>
              {pending ? "Request pending" : "Members only"}
            </Text>
            <Text style={styles.AccessBody}>
              {pending
                ? `Your request to join ${project.name} is waiting for an admin to approve it. You can sign up once you are approved.`
                : "This project is limited to its members. Request access and an admin will approve or deny it."}
            </Text>

            <Pressable
              onPress={() => navigation.navigate("JoinProjects")}
              accessibilityRole="button"
              accessibilityLabel="Open the list of projects available to join"
              style={({ pressed }) => [styles.AccessButton, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.AccessButtonText}>Browse projects to join</Text>
            </Pressable>
          </View>
        )}

        {upcoming.length === 0 ? (
          <EmptyState
            title={archived.length > 0 ? "No upcoming shifts" : "No shifts yet"}
            message={
              archived.length > 0
                ? "Past shifts are in the archive below. Add a new opportunity to fill the calendar again."
                : canManage
                ? "Tap New opportunity to add the first shift to this project."
                : "Nothing is scheduled yet. Check back soon for new shifts."
            }
            actionLabel={canManage ? "New opportunity" : undefined}
            onAction={
              canManage
                ? () => navigation.navigate("OpportunityEditor", { projectId: project.id })
                : undefined
            }
          />
        ) : (
          upcoming.map((opportunity) => {
            const signedUp = isSignedUp(opportunity.id);
            const remaining = spotsLeft(opportunity, viewerId, signedUp);
            const full = remaining === 0;
            const names = attendeeNames(opportunity, members, viewerId, signedUp);

            return (
              <View key={opportunity.id} style={styles.OpportunityCard}>
                <View style={styles.OpportunityInfo}>
                  <Text style={styles.OpportunityTitle}>{opportunity.title}</Text>
                  <Text style={styles.OpportunityMeta}>
                    {eventWhenLabel(opportunity.startsAt, opportunity.endsAt)}
                  </Text>
                  {!!opportunity.where && (
                    <Text style={styles.OpportunityMeta}>{opportunity.where}</Text>
                  )}
                  {/* The count says how much room is left; the action to the
                      right says why it cannot be taken. */}
                  <Text style={styles.OpportunitySpots}>
                    {`${remaining} ${remaining === 1 ? "spot" : "spots"} left`}
                    {signedUp && <Text style={styles.YouAreIn}> · You're in</Text>}
                  </Text>
                  <Text style={styles.OpportunityAttendees}>
                    {names.length > 0 ? `Signed up · ${names.join(", ")}` : "No one signed up yet"}
                  </Text>

                  {/* Whoever runs the project edits a shift where it is listed. */}
                  {canManage && (
                    <Pressable
                      onPress={() =>
                        navigation.navigate("OpportunityEditor", { eventId: opportunity.id })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Edit opportunity ${opportunity.title}`}
                      hitSlop={8}
                      style={({ pressed }) => [styles.EditLink, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={styles.EditLinkText}>Edit</Text>
                    </Pressable>
                  )}
                </View>

                {!canSignUp ? (
                  <View style={styles.LockedChip}>
                    <Text style={styles.LockedChipText}>🔒 Locked</Text>
                  </View>
                ) : full && !signedUp ? (
                  <View style={styles.LockedChip}>
                    <Text style={styles.LockedChipText}>Full</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => startSignUp(opportunity)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      signedUp
                        ? `Withdraw from ${opportunity.title}`
                        : `Sign up for ${opportunity.title}`
                    }
                    style={({ pressed }) => [
                      styles.SignUpButton,
                      signedUp && styles.SignUpButtonActive,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Text style={[styles.SignUpText, signedUp && styles.SignUpTextActive]}>
                      {signedUp ? "Signed Up ✓" : "Sign Up"}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })
        )}

        {archived.length > 0 && (
          <>
            <View style={styles.ArchiveHeader}>
              <Text style={styles.ArchiveTitle}>Past opportunities</Text>
              <Text style={styles.ArchiveCount}>{archived.length}</Text>
            </View>

            <Text style={styles.ArchiveNote}>
              Cleared {ARCHIVE_RETENTION_DAYS} days after a shift ends to save space. Logged hours
              are kept separately, so the organization's totals stay accurate.
            </Text>

            {archived.map((opportunity) => {
              const wasIn = opportunity.signedUpIds.includes(viewerId);

              return (
                <View key={opportunity.id} style={styles.ArchiveRow}>
                  <Text style={styles.ArchiveRowTitle} numberOfLines={1}>
                    {opportunity.title}
                  </Text>
                  <Text style={styles.ArchiveRowMeta}>
                    {eventWhenLabel(opportunity.startsAt, opportunity.endsAt)}
                  </Text>
                  {/* The archive keeps who signed up, not who attended: there
                      is no attendance record to count. */}
                  <Text style={styles.ArchiveRowMeta}>
                    {`${opportunity.signedUpIds.length} signed up`}
                    {wasIn && <Text style={styles.YouAreIn}> · You were in</Text>}
                  </Text>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      <SignUpConflictModal
        conflicts={pendingSignUp?.clashes ?? null}
        joining={pendingSignUp?.title ?? ""}
        onCancel={() => setPendingSignUp(null)}
        onConfirm={() => {
          if (pendingSignUp) {
            toggleOpportunitySignUp(pendingSignUp.id);
          }

          setPendingSignUp(null);
        }}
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
  AdminActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 20,
  },
  NewOpportunityButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  NewOpportunityText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  MembersButton: {
    borderWidth: 1,
    borderColor: Colors.borderBold,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  MembersButtonText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  AccessCard: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderMuted,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },
  AccessTitle: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  AccessBody: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  AccessButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
    marginTop: 14,
  },
  AccessButtonText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  OpportunityCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  OpportunityInfo: {
    flex: 1,
    paddingRight: 12,
  },
  OpportunityTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  OpportunityMeta: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 4,
  },
  OpportunitySpots: {
    color: Colors.accentBlue,
    fontSize: 12,
    marginTop: 6,
  },
  OpportunityAttendees: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  YouAreIn: {
    color: Colors.success,
    fontWeight: "600",
  },
  EditLink: {
    alignSelf: "flex-start",
    marginTop: 10,
  },
  EditLinkText: {
    color: Colors.accentBlue,
    fontSize: 12,
    fontWeight: "600",
  },
  SignUpButton: {
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  SignUpButtonActive: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  SignUpText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  SignUpTextActive: {
    color: Colors.secondaryText,
  },
  LockedChip: {
    backgroundColor: Colors.borderFaint,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  LockedChipText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
  ArchiveHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 26,
    marginBottom: 4,
  },
  ArchiveTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  ArchiveCount: {
    color: Colors.secondaryText,
    fontSize: 13,
    fontWeight: "600",
  },
  ArchiveNote: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
    marginBottom: 12,
  },
  ArchiveRow: {
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  ArchiveRowTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  ArchiveRowMeta: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 4,
  },
});
