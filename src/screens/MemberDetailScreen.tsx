import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { isAdmin } from "../domain/access";
import { loggedAtLabel } from "../domain/dates";
import type { RosterStackParamList } from "../navigation/RosterStack";

type Props = NativeStackScreenProps<RosterStackParamList, "MemberDetail">;

/**
 * One volunteer from the roster: their hours by project, what they logged
 * lately, and the admin actions on them — a role change, a project to run, or
 * removal from the organization. The member id never appears on screen.
 */
export default function MemberDetailScreen({ navigation, route }: Props) {
  const {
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

  const [confirmRemove, setConfirmRemove] = useState(false);

  const member = members.find((entry) => entry.id === route.params.userId);

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Back to roster"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Roster</Text>
    </Pressable>
  );

  if (!isAdmin(viewerRole)) {
    return (
      <View style={styles.Screen}>
        <View style={styles.Content}>
          {back}
          <Text style={styles.Title}>Admins only</Text>
          <Text style={styles.Subtitle}>Only organization admins can manage volunteers.</Text>
        </View>
      </View>
    );
  }

  if (!member) {
    return (
      <View style={styles.Screen}>
        <View style={styles.Content}>
          {back}
          <Text style={styles.Title}>Volunteer unavailable</Text>
          <Text style={styles.Subtitle}>This person is no longer on the roster.</Text>
        </View>
      </View>
    );
  }

  const entries = hoursFor(member.id);
  const totalHours = entries.reduce((sum, entry) => sum + entry.hours, 0);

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

  const approvedProjects = projects.filter((project) =>
    membershipsOf(member.id).some(
      (entry) => entry.projectId === project.id && entry.status === "approved"
    )
  );

  const isCoordinator = (projectId: number) =>
    membershipsOf(member.id).some(
      (entry) => entry.projectId === projectId && entry.coordinator && entry.status === "approved"
    );

  const isSelf = member.id === viewerId;

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>{member.name}</Text>
        <Text style={styles.Subtitle}>
          {member.role === "admin" ? "Administrator" : "Volunteer"} · {totalHours} hrs logged
        </Text>

        <Text style={styles.SectionLabel}>Hours by project</Text>

        {byProject.length === 0 ? (
          <Text style={styles.Empty}>No hours logged yet.</Text>
        ) : (
          <View style={styles.Card}>
            {byProject.map((row) => (
              <View key={row.label} style={styles.CardRow}>
                <Text style={styles.CardName}>{row.label}</Text>
                <Text style={styles.CardHours}>{row.hours} hrs</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.SectionLabel}>Recent submissions</Text>

        {entries.length === 0 ? (
          <Text style={styles.Empty}>Nothing submitted yet.</Text>
        ) : (
          entries.slice(0, 6).map((entry) => {
            const label =
              entry.projectName ||
              projects.find((project) => project.id === entry.projectId)?.name ||
              "Unposted project";

            return (
              <View key={entry.id} style={styles.Card}>
                <View style={styles.CardRow}>
                  <Text style={styles.CardName}>{label}</Text>
                  <Text style={styles.CardHours}>{entry.hours} hrs</Text>
                </View>
                <Text style={styles.EntryMeta}>{loggedAtLabel(entry.createdAt)}</Text>
                {!!entry.notes && <Text style={styles.EntryNotes}>{entry.notes}</Text>}
              </View>
            );
          })
        )}

        <Text style={styles.SectionLabel}>Project coordinator</Text>

        {approvedProjects.length === 0 ? (
          <Text style={styles.Empty}>
            {member.name} is not approved for any projects yet.
          </Text>
        ) : (
          approvedProjects.map((project) => {
            const coordinates = isCoordinator(project.id);

            return (
              <Pressable
                key={project.id}
                onPress={() => setCoordinator(project.id, member.id, !coordinates)}
                accessibilityRole="button"
                accessibilityLabel={
                  coordinates
                    ? `Stop ${member.name} coordinating ${project.name}`
                    : `Make ${member.name} coordinator of ${project.name}`
                }
                style={({ pressed }) => [styles.ActionRow, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.ActionLabel}>{project.name}</Text>
                <Text style={[styles.ActionState, coordinates && styles.ActionStateOn]}>
                  {coordinates ? "Coordinator" : "Make coordinator"}
                </Text>
              </Pressable>
            );
          })
        )}

        {!isSelf && (
          <>
            <Text style={styles.SectionLabel}>Access</Text>

            <Pressable
              onPress={() =>
                setMemberRole(member.id, member.role === "admin" ? "member" : "admin")
              }
              accessibilityRole="button"
              accessibilityLabel={
                member.role === "admin" ? "Remove administrator" : "Make administrator"
              }
              style={({ pressed }) => [styles.ActionRow, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.ActionLabel}>
                {member.role === "admin" ? "Remove administrator" : "Make administrator"}
              </Text>
              <Text style={styles.ActionChevron}>›</Text>
            </Pressable>

            <Pressable
              onPress={() => (confirmRemove ? removeMember(member.id) : setConfirmRemove(true))}
              accessibilityRole="button"
              accessibilityLabel={
                confirmRemove ? `Confirm removing ${member.name}` : `Remove ${member.name}`
              }
              style={({ pressed }) => [styles.DangerRow, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.DangerText}>
                {confirmRemove ? "Tap again to remove them" : "Remove from organization"}
              </Text>
            </Pressable>
          </>
        )}

        {isSelf && (
          <Text style={styles.Note}>
            This is your own record. Another administrator has to change your role or remove you
            from the organization.
          </Text>
        )}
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
  SectionLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 28,
    marginBottom: 10,
  },
  Empty: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
  },
  Card: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 10,
  },
  CardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 5,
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
  ActionState: {
    color: Colors.secondaryText,
    fontSize: 13,
    fontWeight: "600",
  },
  ActionStateOn: {
    color: "#8FD08A",
  },
  ActionChevron: {
    color: Colors.secondaryText,
    fontSize: 18,
  },
  DangerRow: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(214, 92, 92, 0.5)",
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 6,
  },
  DangerText: {
    color: "#F0B4B4",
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
