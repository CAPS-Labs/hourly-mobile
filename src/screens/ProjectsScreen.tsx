import React from "react";
import { StyleSheet, Text, View } from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import AccountMenu from "../components/AccountMenu";
import EmptyState from "../components/EmptyState";
import PopOnChange from "../components/PopOnChange";
import SquishyPressable from "../components/SquishyPressable";
import StaggerItem from "../components/StaggerItem";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import {
  accessLabel,
  canManageProject,
  isAdmin,
  joinedProjects,
  joinableProjects,
} from "../domain/access";
import { hasEnded } from "../domain/events";
import type { ProjectsStackParamList } from "../navigation/ProjectsStack";
import { useTabTopPadding } from "../utils/useTabTopPadding";

type Props = NativeStackScreenProps<ProjectsStackParamList, "ProjectsHome">;

/**
 * Home of the Projects tab: the projects the viewer serves in, admin controls
 * for editing and membership, and a link to the join screen when other projects
 * accept requests. Who is signed up belongs to each opportunity, so it is shown
 * once the project is opened rather than summarized here.
 */
export default function ProjectsScreen({ navigation }: Props) {
  const {
    organization,
    projects,
    opportunitiesInProject,
    projectMemberships,
    viewerRole,
    viewerId,
    membershipsFor,
  } = useAppState();

  const admin = isAdmin(viewerRole);
  const isFocused = useIsFocused();
  const topPadding = useTabTopPadding();

  // The list holds what the viewer can use today. Projects that still need an
  // approval live on the join screen, reached from the card at the bottom, so no
  // row here has to explain why it is locked.
  const listed = joinedProjects(projects, projectMemberships, viewerRole);
  const joinable = joinableProjects(projects, projectMemberships, viewerRole);

  return (
    <View style={styles.Screen}>
      <TopFadeScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.Content, { paddingTop: topPadding }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.Header}>
          <Text style={styles.Title}>Projects</Text>

          <View style={styles.HeaderActions}>
            {admin && (
              <SquishyPressable
                onPress={() => navigation.navigate("ProjectEditor", {})}
                accessibilityRole="button"
                accessibilityLabel="Create a new project"
                style={styles.NewButton}
                pressedScale={0.94}
              >
                <Text style={styles.NewButtonText}>＋ New</Text>
              </SquishyPressable>
            )}

            <AccountMenu inline />
          </View>
        </View>

        <Text style={styles.Subtitle}>
          Browse opportunities with {organization.name} by project. Open a project to see its
          shifts and sign up.
        </Text>

        {listed.length === 0 && (
          <EmptyState
            title="No projects yet"
            message={
              admin
                ? "Create a project to start adding shifts and members."
                : joinable.length > 0
                ? "Explore projects open to requests, or ask an admin to add you to one."
                : "Ask an admin to add you to a project."
            }
            actionLabel={
              admin ? "New project" : joinable.length > 0 ? "Explore projects" : undefined
            }
            onAction={
              admin
                ? () => navigation.navigate("ProjectEditor", {})
                : joinable.length > 0
                ? () => navigation.navigate("JoinProjects")
                : undefined
            }
          />
        )}

        {listed.map((project, index) => {
          // Finished shifts live in the project's archive, so the card counts
          // and marks only what can still be joined.
          const upcoming = opportunitiesInProject(project.id).filter(
            (opportunity) => !hasEnded(opportunity)
          );
          const inProject = upcoming.some((opportunity) =>
            opportunity.signedUpIds.includes(viewerId)
          );
          const canManage = canManageProject(project.id, projectMemberships, viewerRole);
          const pendingCount = canManage
            ? membershipsFor(project.id).filter((entry) => entry.status === "pending").length
            : 0;

          return (
            <StaggerItem key={project.id} index={index}>
            <View style={styles.ProjectCard}>
              <SquishyPressable
                onPress={() => navigation.navigate("ProjectDetail", { projectId: project.id })}
                accessibilityRole="button"
                accessibilityLabel={`Open project ${project.name}`}
                style={styles.ProjectMain}
                pressedScale={0.985}
              >
                <View style={styles.ProjectInfo}>
                  <Text style={styles.ProjectName}>{project.name}</Text>
                  <Text style={styles.ProjectDescription}>{project.description}</Text>
                  <Text style={styles.ProjectMeta}>
                    {upcoming.length === 0
                      ? "No upcoming shifts"
                      : `${upcoming.length} upcoming ${
                          upcoming.length === 1 ? "shift" : "shifts"
                        }`}
                    {inProject && <Text style={styles.YouAreIn}> · You're in</Text>}
                  </Text>
                </View>

                <Text style={styles.Chevron}>›</Text>
              </SquishyPressable>

              {canManage && (
                <View style={styles.AccessRow}>
                  <View style={styles.LockChip}>
                    <Text style={styles.LockChipText}>{accessLabel(project.access)}</Text>
                  </View>

                  <View style={styles.AdminActions}>
                    {pendingCount > 0 && (
                      <SquishyPressable
                        onPress={() => navigation.navigate("Requests")}
                        accessibilityRole="button"
                        accessibilityLabel={`Review ${pendingCount} pending requests for ${project.name}`}
                        style={styles.PendingChip}
                        pressedScale={0.94}
                      >
                        <PopOnChange value={pendingCount} active={isFocused}>
                          <Text style={styles.PendingChipText}>{pendingCount} pending</Text>
                        </PopOnChange>
                      </SquishyPressable>
                    )}

                    <SquishyPressable
                      onPress={() => navigation.navigate("ProjectMembers", { projectId: project.id })}
                      accessibilityRole="button"
                      accessibilityLabel={`Open member management for ${project.name}`}
                      style={styles.EditButton}
                      pressedScale={0.94}
                    >
                      <Text style={styles.EditButtonText}>Members</Text>
                    </SquishyPressable>

                    <SquishyPressable
                      onPress={() =>
                        navigation.navigate("ProjectEditor", { projectId: project.id })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Edit project ${project.name}`}
                      style={styles.EditButton}
                      pressedScale={0.94}
                    >
                      <Text style={styles.EditButtonText}>Edit</Text>
                    </SquishyPressable>
                  </View>
                </View>
              )}
            </View>
            </StaggerItem>
          );
        })}

        {!admin && joinable.length > 0 && (
          <StaggerItem index={listed.length}>
            <SquishyPressable
              onPress={() => navigation.navigate("JoinProjects")}
              accessibilityRole="button"
              accessibilityLabel="Open the list of projects available to join"
              style={styles.JoinCard}
              pressedScale={0.98}
            >
              <View style={styles.ProjectInfo}>
                <Text style={styles.JoinTitle}>Explore other projects</Text>
                <Text style={styles.JoinBody}>
                  {joinable.length === 1
                    ? "1 project open to requests"
                    : `${joinable.length} projects open to requests`}
                </Text>
              </View>

              <Text style={styles.Chevron}>›</Text>
            </SquishyPressable>
          </StaggerItem>
        )}
      </TopFadeScrollView>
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
    paddingBottom: 40,
  },
  Header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  HeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 40,
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  NewButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  NewButtonText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 22,
  },
  ProjectCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  ProjectMain: {
    flexDirection: "row",
    alignItems: "center",
  },
  ProjectInfo: {
    flex: 1,
    paddingRight: 12,
  },
  ProjectName: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: "600",
  },
  ProjectDescription: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  ProjectMeta: {
    color: Colors.accentBlue,
    fontSize: 12,
    marginTop: 8,
  },
  YouAreIn: {
    color: Colors.success,
    fontWeight: "600",
  },
  Chevron: {
    color: Colors.secondaryText,
    fontSize: 24,
    fontWeight: "300",
    paddingBottom: 2,
  },
  AccessRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  LockChip: {
    backgroundColor: Colors.borderFaint,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  LockChipText: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
  },
  AdminActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  PendingChip: {
    backgroundColor: Colors.accentBlueSoft,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginRight: 8,
  },
  PendingChipText: {
    color: Colors.accentBlue,
    fontSize: 11,
    fontWeight: "600",
  },
  EditButton: {
    borderWidth: 1,
    borderColor: Colors.borderBold,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginLeft: 8,
  },
  EditButtonText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  JoinCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    padding: 16,
    marginTop: 4,
  },
  JoinTitle: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  JoinBody: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 4,
  },
});
