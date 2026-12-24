import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import ConfirmDialog from "../components/ConfirmDialog";
import { useToast } from "../components/Toast";
import { Colors } from "../constants/colors";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { accessLabel, canManageProject } from "../domain/access";
import type { AppTabsParamList } from "../navigation/AppTabs";
import type { ProjectsStackParamList } from "../navigation/ProjectsStack";
import type { ProjectMembership } from "../types/models";

type Navigation = NativeStackNavigationProp<ProjectsStackParamList>;
type Route = RouteProp<ProjectsStackParamList, "ProjectMembers">;

/**
 * One project's roster: who is waiting, who is in, and who can be added.
 * Kept separate from the project form so approvals commit immediately instead
 * of waiting on a Save button that the form's text fields need.
 */
export default function ProjectMembersScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<Route>();
  const tabs = navigation.getParent<BottomTabNavigationProp<AppTabsParamList>>();
  const fromHome = route.params.fromHome === true;
  const {
    projects,
    viewerRole,
    members,
    membershipsFor,
    setProjectMembership,
    undoProjectDecision,
    projectMemberships,
  } = useAppState();
  const { showToast } = useToast();
  const [removing, setRemoving] = useState<ProjectMembership | null>(null);

  const project = projects.find((entry) => entry.id === route.params.projectId);

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Return to project details"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Back</Text>
    </Pressable>
  );

  if (!canManageProject(route.params.projectId, projectMemberships, viewerRole)) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins, or this project's coordinator, can manage who is in a project."
        back={back}
      />
    );
  }

  if (!project) {
    return (
      <MessageScreen
        title="Project unavailable"
        message="This project no longer exists."
        back={back}
      />
    );
  }

  // Ids are for the data layer; the list only ever names people.
  const memberName = (userId: string) => {
    const member = members.find((entry) => entry.id === userId);
    return member ? member.name : "A volunteer";
  };

  const memberships = membershipsFor(project.id);
  const pendingRequests = memberships.filter((entry) => entry.status === "pending");
  const approvedMembers = memberships.filter((entry) => entry.status === "approved");

  // People with no standing, or a previous denial, can be added directly.
  const addableMembers = members.filter(
    (member) =>
      !memberships.some(
        (entry) =>
          entry.userId === member.id &&
          (entry.status === "approved" || entry.status === "pending")
      )
  );

  const decideRequest = (entry: ProjectMembership, status: "approved" | "denied") => {
    const name = memberName(entry.userId);

    const revision = setProjectMembership(project.id, entry.userId, status);
    showToast(
      `${name} ${status === "approved" ? "approved for" : "denied for"} ${project.name}`,
      "success",
      {
        label: "Undo",
        onPress: () => {
          if (!undoProjectDecision(project.id, entry.userId, status, revision)) {
            showToast(
              "Undo is no longer available because this membership changed.",
              "error"
            );
          }
        },
      }
    );
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>Members</Text>
        <Text style={styles.Subtitle}>
          {project.name} · {accessLabel(project.access)}
        </Text>

        {project.access === "open" ? (
          <View style={styles.Notice}>
            <Text style={styles.NoticeTitle}>Everyone already has access</Text>
            <Text style={styles.NoticeBody}>
              {project.name} is open to every member, so there is nobody to approve and nothing to
              grant. Switch it to Requests or Invite only to limit who can take part.
            </Text>

            <Pressable
              onPress={() => {
                if (fromHome) {
                  tabs?.navigate("Projects", {
                    screen: "ProjectEditor",
                    params: { projectId: project.id },
                  });
                } else {
                  navigation.navigate("ProjectEditor", { projectId: project.id });
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={`Change access settings for ${project.name}`}
              style={({ pressed }) => [styles.NoticeButton, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.NoticeButtonText}>Change access</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {project.access === "request" && (
              <>
                <Text style={styles.SectionLabel}>
                  Pending requests{pendingRequests.length > 0 ? ` (${pendingRequests.length})` : ""}
                </Text>

                {pendingRequests.length === 0 ? (
                  <Text style={styles.Hint}>No pending requests.</Text>
                ) : (
                  pendingRequests.map((entry) => (
                    <View key={entry.userId} style={styles.MemberRow}>
                      <Text style={styles.MemberName}>{memberName(entry.userId)}</Text>

                      <View style={styles.MemberActions}>
                        <Pressable
                          onPress={() => decideRequest(entry, "approved")}
                          accessibilityRole="button"
                          accessibilityLabel={`Approve ${memberName(entry.userId)} for this project`}
                          style={({ pressed }) => [
                            styles.ApproveButton,
                            pressed && { opacity: 0.75 },
                          ]}
                        >
                          <Text style={styles.ApproveText}>Approve</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => decideRequest(entry, "denied")}
                          accessibilityRole="button"
                          accessibilityLabel={`Deny ${memberName(entry.userId)} access to this project`}
                          style={({ pressed }) => [styles.DenyButton, pressed && { opacity: 0.75 }]}
                        >
                          <Text style={styles.DenyText}>Deny</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </>
            )}

            <Text style={styles.SectionLabel}>
              People with access{approvedMembers.length > 0 ? ` (${approvedMembers.length})` : ""}
            </Text>

            {approvedMembers.length === 0 ? (
              <Text style={styles.Hint}>
                {project.access === "invite"
                  ? "Nobody yet. Add someone below and only they will see this project."
                  : "Nobody has been approved yet."}
              </Text>
            ) : (
              approvedMembers.map((entry) => (
                <View key={entry.userId} style={styles.MemberRow}>
                  <Text style={styles.MemberName}>{memberName(entry.userId)}</Text>

                  <Pressable
                    onPress={() => setRemoving(entry)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${memberName(entry.userId)} from this project`}
                    style={({ pressed }) => [styles.DenyButton, pressed && { opacity: 0.75 }]}
                  >
                    <Text style={styles.DenyText}>Remove</Text>
                  </Pressable>
                </View>
              ))
            )}

            {addableMembers.length > 0 && (
              <>
                <Text style={styles.SectionLabel}>Add someone</Text>

                {addableMembers.map((member) => (
                  <View key={member.id} style={styles.MemberRow}>
                    <Text style={styles.MemberName}>{member.name}</Text>

                    <Pressable
                      onPress={() => setProjectMembership(project.id, member.id, "approved")}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${member.name} to this project`}
                      style={({ pressed }) => [styles.AddButton, pressed && { opacity: 0.75 }]}
                    >
                      <Text style={styles.AddText}>Add</Text>
                    </Pressable>
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={removing !== null}
        title="Remove from project?"
        message={
          removing
            ? `${memberName(removing.userId)} loses access to ${project.name}, and their sign-ups for its shifts are removed.`
            : ""
        }
        confirmLabel="Remove"
        destructive
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) {
            setProjectMembership(project.id, removing.userId, null);
          }

          setRemoving(null);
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
  Notice: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
  },
  NoticeTitle: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  NoticeBody: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  NoticeButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  NoticeButtonText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  SectionLabel: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
    marginTop: 18,
    marginBottom: 10,
  },
  Hint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  MemberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  MemberName: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "500",
    flexShrink: 1,
    paddingRight: 10,
  },
  MemberActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  ApproveButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  ApproveText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  DenyButton: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginLeft: 8,
  },
  DenyText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
  AddButton: {
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  AddText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
});
