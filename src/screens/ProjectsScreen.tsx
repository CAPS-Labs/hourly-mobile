import React, { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import ListFilters from "../components/ListFilters";
import type { FilterOption } from "../components/ListFilters";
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
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const admin = isAdmin(viewerRole);

  // The list holds what the viewer can use today. Projects that still need an
  // approval live on the join screen, reached from the card at the bottom, so no
  // row here has to explain why it is locked.
  const listed = joinedProjects(projects, projectMemberships, viewerRole);
  const joinable = joinableProjects(projects, projectMemberships, viewerRole);

  // Finished shifts live in the project's archive, so each row counts and marks
  // only what can still be joined.
  const rows = listed.map((project) => {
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

    return { project, upcoming, inProject, canManage, pendingCount };
  });

  const managesAny = rows.some((row) => row.canManage);
  const filterOptions: FilterOption[] = [
    { value: "all", label: "All" },
    { value: "upcoming", label: "Upcoming" },
    ...(managesAny ? [{ value: "pending", label: "Pending" }] : []),
    { value: "open", label: "Open" },
  ];

  // Losing the last project the viewer manages removes the Pending chip, so the
  // list falls back to All instead of hiding every project.
  const activeFilter = filter === "pending" && !managesAny ? "all" : filter;
  const search = query.trim().toLowerCase();
  const filteredRows = rows.filter((row) => {
    if (
      search &&
      !`${row.project.name} ${row.project.description}`.toLowerCase().includes(search)
    ) {
      return false;
    }

    if (activeFilter === "upcoming") {
      return row.upcoming.length > 0;
    }

    if (activeFilter === "pending") {
      return row.pendingCount > 0;
    }

    if (activeFilter === "open") {
      return row.project.access === "open";
    }

    return true;
  });

  const hasFilters = search.length > 0 || activeFilter !== "all";

  const clearFilters = () => {
    setQuery("");
    setFilter("all");
  };

  const header = (
    <>
      <View style={styles.Header}>
        <Text style={styles.Title}>Projects</Text>

        {admin && (
          <Pressable
            onPress={() => navigation.navigate("ProjectEditor", {})}
            accessibilityRole="button"
            accessibilityLabel="Create a new project"
            style={({ pressed }) => [styles.NewButton, pressed && { opacity: 0.75 }]}
          >
            <Text style={styles.NewButtonText}>＋ New</Text>
          </Pressable>
        )}
      </View>

      <Text style={styles.Subtitle}>
        Browse opportunities with {organization.name} by project. Open a project to see its
        shifts and sign up.
      </Text>

      <ListFilters
        query={query}
        onChangeQuery={setQuery}
        placeholder="Search projects"
        accessibilityLabel="Search projects by name or description"
        options={filterOptions}
        selected={activeFilter}
        onSelect={setFilter}
        style={styles.Filters}
      />
    </>
  );

  const footer =
    !admin && joinable.length > 0 ? (
      <Pressable
        onPress={() => navigation.navigate("JoinProjects")}
        accessibilityRole="button"
        accessibilityLabel="Open the list of projects available to join"
        style={({ pressed }) => [styles.JoinCard, pressed && styles.CardPressed]}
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
      </Pressable>
    ) : undefined;

  return (
    <View style={styles.Screen}>
      <FlatList
        style={styles.List}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        data={filteredRows}
        keyExtractor={(row) => String(row.project.id)}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View>
            <Text style={styles.Empty}>
              {listed.length === 0
                ? "You are not in any projects yet."
                : "No projects match your search and filters."}
            </Text>

            {listed.length > 0 && hasFilters && (
              <Pressable
                onPress={clearFilters}
                accessibilityRole="button"
                accessibilityLabel="Clear project search and filters"
                style={({ pressed }) => [styles.ClearButton, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.ClearButtonText}>Clear filters</Text>
              </Pressable>
            )}
          </View>
        }
        renderItem={({ item: row }) => {
          const { project, upcoming, inProject, canManage, pendingCount } = row;

          return (
            <View style={styles.ProjectCard}>
              <Pressable
                onPress={() => navigation.navigate("ProjectDetail", { projectId: project.id })}
                accessibilityRole="button"
                accessibilityLabel={`Open project ${project.name}`}
                style={({ pressed }) => [styles.ProjectMain, pressed && styles.CardPressed]}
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
              </Pressable>

              {canManage && (
                <View style={styles.AccessRow}>
                  <View style={styles.LockChip}>
                    <Text style={styles.LockChipText}>{accessLabel(project.access)}</Text>
                  </View>

                  <View style={styles.AdminActions}>
                    {pendingCount > 0 && (
                      <Pressable
                        onPress={() => navigation.navigate("Requests")}
                        accessibilityRole="button"
                        accessibilityLabel={`Review ${pendingCount} pending requests for ${project.name}`}
                        style={({ pressed }) => [styles.PendingChip, pressed && { opacity: 0.75 }]}
                      >
                        <Text style={styles.PendingChipText}>{pendingCount} pending</Text>
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => navigation.navigate("ProjectMembers", { projectId: project.id })}
                      accessibilityRole="button"
                      accessibilityLabel={`Open member management for ${project.name}`}
                      style={({ pressed }) => [styles.EditButton, pressed && { opacity: 0.75 }]}
                    >
                      <Text style={styles.EditButtonText}>Members</Text>
                    </Pressable>

                    <Pressable
                      onPress={() =>
                        navigation.navigate("ProjectEditor", { projectId: project.id })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Edit project ${project.name}`}
                      style={({ pressed }) => [styles.EditButton, pressed && { opacity: 0.75 }]}
                    >
                      <Text style={styles.EditButtonText}>Edit</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          );
        }}
        ListFooterComponent={footer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  List: {
    flex: 1,
  },
  Content: {
    paddingHorizontal: 20,
    paddingTop: 100,
    paddingBottom: 40,
  },
  Header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
    marginBottom: 18,
  },
  Filters: {
    marginBottom: 18,
  },
  Empty: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
  },
  ClearButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  ClearButtonText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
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
  CardPressed: {
    opacity: 0.8,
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
    color: "#4A90E2",
    fontSize: 12,
    marginTop: 8,
  },
  YouAreIn: {
    color: "#8FD08A",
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
    backgroundColor: "rgba(255, 255, 255, 0.06)",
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
    backgroundColor: "rgba(74, 144, 226, 0.18)",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginRight: 8,
  },
  PendingChipText: {
    color: "#4A90E2",
    fontSize: 11,
    fontWeight: "600",
  },
  EditButton: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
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
    backgroundColor: "rgba(255, 255, 255, 0.03)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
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
