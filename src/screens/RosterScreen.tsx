import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { isAdmin } from "../domain/access";
import { loggedAtLabel } from "../domain/dates";
import type { RosterStackParamList } from "../navigation/RosterStack";

type Props = NativeStackScreenProps<RosterStackParamList, "RosterHome">;

/**
 * The admin's roster: every volunteer with their hours, alphabetical by last
 * name. Ids stay out of the UI; a row opens the person for the details and actions.
 */
export default function RosterScreen({ navigation }: Props) {
  const {
    organization,
    roster,
    volunteerCount,
    organizationTotalHours,
    viewerRole,
    membershipsOf,
  } = useAppState();

  if (!isAdmin(viewerRole)) {
    return (
      <View style={styles.Screen}>
        <View style={styles.Content}>
          <Text style={styles.Title}>Admins only</Text>
          <Text style={styles.Subtitle}>
            Only organization admins can see the roster and manage volunteers.
          </Text>
        </View>
      </View>
    );
  }

  const coordinatesSomething = (userId: string) =>
    membershipsOf(userId).some((entry) => entry.coordinator && entry.status === "approved");

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.Title}>Roster</Text>
        <Text style={styles.Subtitle}>
          Everyone serving with {organization.name}, by last name.
        </Text>

        <View style={styles.SummaryRow}>
          <View style={styles.SummaryTile}>
            <Text style={styles.SummaryValue}>{volunteerCount}</Text>
            <Text style={styles.SummaryLabel}>Volunteers</Text>
          </View>

          <View style={styles.SummaryTile}>
            <Text style={styles.SummaryValue}>{organizationTotalHours}</Text>
            <Text style={styles.SummaryLabel}>Hours logged</Text>
          </View>
        </View>

        {roster.map((member) => (
          <Pressable
            key={member.id}
            onPress={() => navigation.navigate("MemberDetail", { userId: member.id })}
            accessibilityRole="button"
            accessibilityLabel={`Manage ${member.name}`}
            style={({ pressed }) => [styles.Row, pressed && { opacity: 0.8 }]}
          >
            <View style={styles.RowMain}>
              <Text style={styles.MemberName}>{member.name}</Text>

              <View style={styles.Badges}>
                {member.role === "admin" && (
                  <Text style={styles.AdminBadge}>Administrator</Text>
                )}
                {coordinatesSomething(member.id) && (
                  <Text style={styles.CoordinatorBadge}>Coordinator</Text>
                )}
              </View>

              <Text style={styles.MemberMeta}>
                {member.lastLoggedAt
                  ? `Last logged ${loggedAtLabel(member.lastLoggedAt)}`
                  : "No hours logged yet"}
              </Text>
            </View>

            <Text style={styles.MemberHours}>{member.hours} hrs</Text>
          </Pressable>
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
    paddingTop: 100,
    paddingBottom: 40,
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
  SummaryRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
    marginBottom: 26,
  },
  SummaryTile: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: "center",
  },
  SummaryValue: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: "700",
  },
  SummaryLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 6,
  },
  Row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  RowMain: {
    flexShrink: 1,
    paddingRight: 12,
  },
  MemberName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  Badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  AdminBadge: {
    color: "#8FD08A",
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  CoordinatorBadge: {
    color: "#4A90E2",
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  MemberMeta: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 6,
  },
  MemberHours: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
});
