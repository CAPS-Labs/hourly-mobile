import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import { useToast } from "../components/Toast";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { canManageProject, isAdmin } from "../domain/access";
import type { ProjectsStackParamList } from "../navigation/ProjectsStack";

type Navigation = NativeStackNavigationProp<ProjectsStackParamList>;
type Route = RouteProp<ProjectsStackParamList, "Requests">;

/**
 * Every pending project request in one place. Approving is a queue job that
 * spans projects, so it does not belong inside a single project's form.
 */
export default function RequestsScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<Route>();
  const fromHome = route.params?.fromHome === true;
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

  // The screen is mounted in both stacks. Going back returns to the screen that
  // opened it, so Home stays selected when Requests was opened from Home.
  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel={fromHome ? "Return to home" : "Return to projects"}
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>{fromHome ? "‹ Home" : "‹ Projects"}</Text>
    </Pressable>
  );

  // Admins answer every project's queue; a coordinator answers only their own.
  const managed = projects.filter((project) =>
    canManageProject(project.id, projectMemberships, viewerRole)
  );

  if (!isAdmin(viewerRole) && managed.length === 0) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins and a project's coordinator can approve requests to join it."
        back={back}
      />
    );
  }

  // Ids are for the data layer; the queue only ever names people.
  const memberName = (userId: string) => {
    const member = members.find((entry) => entry.id === userId);
    return member ? member.name : "A volunteer";
  };

  // Projects with nobody waiting are dropped entirely, so the queue is exactly
  // as long as the work left.
  const groups = managed
    .map((project) => ({
      project,
      pending: membershipsFor(project.id).filter((entry) => entry.status === "pending"),
    }))
    .filter((group) => group.pending.length > 0);

  const total = groups.reduce((sum, group) => sum + group.pending.length, 0);

  const decideRequest = (
    projectId: number,
    projectName: string,
    userId: string,
    status: "approved" | "denied"
  ) => {
    const name = memberName(userId);

    const revision = setProjectMembership(projectId, userId, status);
    showToast(`${name} ${status === "approved" ? "approved for" : "denied for"} ${projectName}`, "success", {
      label: "Undo",
      onPress: () => {
        if (!undoProjectDecision(projectId, userId, status, revision)) {
          showToast(
            "Undo is no longer available because this membership changed.",
            "error"
          );
        }
      },
    });
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>Requests</Text>
        <Text style={styles.Subtitle}>
          {total === 0
            ? "Members who ask to join a project will appear here for approval."
            : `${total} ${total === 1 ? "member is" : "members are"} waiting to join a project.`}
        </Text>

        {groups.length === 0 && (
          <Text style={styles.Empty}>
            No pending requests. Nothing needs your attention right now.
          </Text>
        )}

        {groups.map(({ project, pending }) => (
          <View key={project.id} style={styles.Group}>
            <View style={styles.GroupHeader}>
              <Text style={styles.GroupName}>{project.name}</Text>
              <View style={styles.GroupCount}>
                <Text style={styles.GroupCountText}>{pending.length}</Text>
              </View>
            </View>

            {pending.map((entry) => (
              <View key={entry.userId} style={styles.RequestRow}>
                <Text style={styles.MemberName}>{memberName(entry.userId)}</Text>

                <View style={styles.RowActions}>
                  <Pressable
                    onPress={() => decideRequest(project.id, project.name, entry.userId, "approved")}
                    accessibilityRole="button"
                    accessibilityLabel={`Approve ${memberName(entry.userId)} to join ${project.name}`}
                    style={({ pressed }) => [styles.ApproveButton, pressed && { opacity: 0.75 }]}
                  >
                    <Text style={styles.ApproveText}>Approve</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => decideRequest(project.id, project.name, entry.userId, "denied")}
                    accessibilityRole="button"
                    accessibilityLabel={`Deny ${memberName(entry.userId)} access to ${project.name}`}
                    style={({ pressed }) => [styles.DenyButton, pressed && { opacity: 0.75 }]}
                  >
                    <Text style={styles.DenyText}>Deny</Text>
                  </Pressable>
                </View>
              </View>
            ))}

            <Pressable
              onPress={() =>
                navigation.navigate("ProjectMembers", { projectId: project.id, fromHome })
              }
              accessibilityRole="button"
              accessibilityLabel={`Open member management for ${project.name}`}
              style={({ pressed }) => [styles.ManageLink, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.ManageLinkText}>Manage {project.name} members ›</Text>
            </Pressable>
          </View>
        ))}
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
  Empty: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
  },
  Group: {
    marginBottom: 24,
  },
  GroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  GroupName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  GroupCount: {
    backgroundColor: "rgba(74, 144, 226, 0.18)",
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 8,
    marginLeft: 8,
  },
  GroupCountText: {
    color: "#4A90E2",
    fontSize: 11,
    fontWeight: "600",
  },
  RequestRow: {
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
  RowActions: {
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
  ManageLink: {
    alignSelf: "flex-start",
    marginTop: 6,
  },
  ManageLinkText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
});
