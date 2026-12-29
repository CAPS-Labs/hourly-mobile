import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import EmptyState from "../components/EmptyState";
import SquishyPressable from "../components/SquishyPressable";
import StaggerItem from "../components/StaggerItem";
import StatusPill from "../components/StatusPill";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import {
  canRequestAccess,
  isAdmin,
  joinableProjects,
  statusInProject,
} from "../domain/access";
import type { ProjectsStackParamList } from "../navigation/ProjectsStack";

type Props = NativeStackScreenProps<ProjectsStackParamList, "JoinProjects">;

/**
 * The one place a member asks to join a project. The Projects list only shows
 * projects they are already in, so registering interest is a separate errand
 * rather than a button attached to every locked row.
 */
export default function JoinProjectsScreen({ navigation }: Props) {
  const {
    projects,
    projectMemberships,
    viewerRole,
    requestProjectAccess,
    cancelProjectAccessRequest,
  } = useAppState();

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

  // Admins already have access to everything, so there is nothing to request.
  if (isAdmin(viewerRole)) {
    return (
      <View style={styles.Screen}>
        <View style={styles.Content}>
          {back}
          <Text style={styles.Title}>Nothing to join</Text>
          <Text style={styles.Subtitle}>
            As an admin you already have access to every project. Use Projects to change a
            project's access, or add members from its Members screen.
          </Text>
        </View>
      </View>
    );
  }

  const candidates = joinableProjects(projects, projectMemberships, viewerRole);
  const available = candidates.filter((project) =>
    canRequestAccess(project, projectMemberships, viewerRole)
  );
  const waiting = candidates.filter(
    (project) => statusInProject(project.id, projectMemberships) === "pending"
  );

  return (
    <View style={styles.Screen}>
      <TopFadeScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>Join a project</Text>
        <Text style={styles.Subtitle}>
          Ask to join a project here. An admin approves or denies each request, and you can sign
          up for its opportunities once you are in.
        </Text>

        {available.length === 0 && waiting.length === 0 && (
          <EmptyState
            title="Nothing to join right now"
            message="New projects open to requests will show up here. An admin can also add you to a project directly."
            actionLabel="Back to projects"
            onAction={() => navigation.navigate("ProjectsHome")}
          />
        )}

        {available.length > 0 && (
          <>
            <Text style={styles.SectionTitle}>Available to join</Text>

            {available.map((project, index) => {
              const denied = statusInProject(project.id, projectMemberships) === "denied";

              return (
                <StaggerItem key={project.id} index={index}>
                <View style={styles.Card}>
                  <View style={styles.CardInfo}>
                    <Text style={styles.CardName}>{project.name}</Text>
                    <Text style={styles.CardBody}>{project.description}</Text>
                    {denied && (
                      <Text style={styles.DeniedNote}>
                        Your last request was denied. You can ask again.
                      </Text>
                    )}
                  </View>

                  <SquishyPressable
                    onPress={() => requestProjectAccess(project.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Submit a request to join ${project.name}`}
                    style={styles.RequestButton}
                    pressedScale={0.94}
                  >
                    <Text style={styles.RequestButtonText}>
                      {denied ? "Ask again" : "Request to join"}
                    </Text>
                  </SquishyPressable>
                </View>
                </StaggerItem>
              );
            })}
          </>
        )}

        {waiting.length > 0 && (
          <>
            <Text style={styles.SectionTitle}>Waiting for approval</Text>

            {waiting.map((project, index) => (
              <StaggerItem key={project.id} index={available.length + index}>
              <View style={styles.Card}>
                <View style={styles.CardInfo}>
                  <Text style={styles.CardName}>{project.name}</Text>
                  <Text style={styles.CardBody}>
                    Your request has been sent. We'll let you know if you are approved. Press cancel to withdraw your request.
                  </Text>
                </View>

                <View style={styles.PendingActions}>
                  <StatusPill status="pending" style={styles.PendingPill} />

                  <SquishyPressable
                    onPress={() => cancelProjectAccessRequest(project.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Cancel your pending request to join ${project.name}`}
                    hitSlop={8}
                    style={styles.RecallButton}
                    pressedScale={0.94}
                  >
                    <Text style={styles.RecallText}>Cancel</Text>
                  </SquishyPressable>
                </View>
              </View>
              </StaggerItem>
            ))}
          </>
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
  SectionTitle: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 10,
    marginTop: 4,
  },
  Card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  CardInfo: {
    flex: 1,
    paddingRight: 12,
  },
  CardName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  CardBody: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  DeniedNote: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
    fontStyle: "italic",
  },
  RequestButton: {
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  RequestButtonText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  PendingActions: {
    alignItems: "flex-end",
  },
  PendingPill: {
    alignSelf: "flex-end",
  },
  RecallButton: {
    borderWidth: 1,
    borderColor: Colors.borderBold,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginTop: 8,
  },
  RecallText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
});
