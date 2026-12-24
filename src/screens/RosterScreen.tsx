import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import AccountMenu from "../components/AccountMenu";
import AnimatedNumber from "../components/AnimatedNumber";
import EmptyState from "../components/EmptyState";
import StaggerItem from "../components/StaggerItem";
import { Colors } from "../constants/colors";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { useAuth } from "../context/AuthContext";
import { isAdmin } from "../domain/access";
import { loggedAtLabel } from "../domain/dates";
import type { RosterStackParamList } from "../navigation/RosterStack";
import { useTabTopPadding } from "../utils/useTabTopPadding";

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
  const { waiting } = useAuth();
  const topPadding = useTabTopPadding();

  if (!isAdmin(viewerRole)) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins can see the roster and manage volunteers."
      />
    );
  }

  const coordinatesSomething = (userId: string) =>
    membershipsOf(userId).some((entry) => entry.coordinator && entry.status === "approved");

  return (
    <View style={styles.Screen}>
      <TopFadeScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.Content, { paddingTop: topPadding }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.HeaderRow}>
          <View style={styles.HeaderText}>
            <Text style={styles.Title}>Roster</Text>
            <Text style={styles.Subtitle}>
              Everyone serving with {organization.name}, by last name.
            </Text>
          </View>

          <AccountMenu inline />
        </View>

        <Pressable
          onPress={() => navigation.navigate("Admit")}
          accessibilityRole="button"
          accessibilityLabel="Open admission and room code tools"
          style={({ pressed }) => [styles.AdmitRow, pressed && { opacity: 0.85 }]}
        >
          <View>
            <Text style={styles.AdmitTitle}>Admission</Text>
            <Text style={styles.AdmitMeta}>
              {waiting.length > 0
                ? `${waiting.length} ${waiting.length === 1 ? "account is" : "accounts are"} waiting`
                : "Room codes and sign-in codes"}
            </Text>
          </View>
          <Text style={styles.AdmitAction}>Open</Text>
        </Pressable>

        <View style={styles.SummaryRow}>
          <View style={styles.SummaryTile}>
            <Text style={styles.SummaryValue}>{volunteerCount}</Text>
            <Text style={styles.SummaryLabel}>Volunteers</Text>
          </View>

          <View style={styles.SummaryTile}>
            <AnimatedNumber value={organizationTotalHours} style={styles.SummaryValue} />
            <Text style={styles.SummaryLabel}>Hours logged</Text>
          </View>
        </View>

        {roster.length === 0 && (
          <EmptyState
            title="No volunteers yet"
            message="Open Admission and share a room code to add the first volunteer to the roster."
            actionLabel="Open admission"
            onAction={() => navigation.navigate("Admit")}
          />
        )}

        {roster.map((member, index) => (
          <StaggerItem key={member.id} index={index}>
            <Pressable
              onPress={() => navigation.navigate("MemberDetail", { userId: member.id })}
              accessibilityRole="button"
              accessibilityLabel={`Open details and actions for ${member.name}`}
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

              <Text style={styles.MemberHours}>
                <AnimatedNumber value={member.hours} /> hrs
              </Text>
            </Pressable>
          </StaggerItem>
        ))}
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
  HeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  HeaderText: {
    flex: 1,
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
  AdmitRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 20,
  },
  AdmitTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  AdmitMeta: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 4,
  },
  AdmitAction: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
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
    color: Colors.success,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  CoordinatorBadge: {
    color: Colors.accentBlue,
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
