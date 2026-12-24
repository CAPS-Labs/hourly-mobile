import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import AccountMenu from "../components/AccountMenu";
import AnimatedNumber from "../components/AnimatedNumber";
import EmptyState from "../components/EmptyState";
import GlowInput from "../components/GlowInput";
import SquishyPressable from "../components/SquishyPressable";
import StaggerItem from "../components/StaggerItem";
import YearEndSummaryCard from "../components/YearEndSummaryCard";
import { Colors } from "../constants/colors";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { useAuth } from "../context/AuthContext";
import { useYearGoal } from "../context/YearGoalContext";
import { isAdmin } from "../domain/access";
import { loggedAtLabel } from "../domain/dates";
import { formatGoalDeadline, goalChipLabel } from "../domain/yearGoal";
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
  const { currentPeriod, progressFor } = useYearGoal();
  const [query, setQuery] = useState("");
  const [needsOnly, setNeedsOnly] = useState(false);
  const topPadding = useTabTopPadding();
  const admin = isAdmin(viewerRole);

  if (!admin) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins can see the roster and manage volunteers."
      />
    );
  }

  const coordinatesSomething = (userId: string) =>
    membershipsOf(userId).some((entry) => entry.coordinator && entry.status === "approved");

  // Search matches the member name, the same way the old list filter worked.
  const search = query.trim().toLowerCase();

  // The goal chip, the Needs hours filter and this roster are admin-only.
  // Search and Needs hours apply together.
  const rows = roster.filter((member) => {
    if (search && !member.name.toLowerCase().includes(search)) {
      return false;
    }

    if (needsOnly && !progressFor(member.id).short) {
      return false;
    }

    return true;
  });
  const clearFilters = () => {
    setQuery("");
    setNeedsOnly(false);
  };

  return (
    <View style={styles.Screen}>
      <TopFadeScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.Content, { paddingTop: topPadding }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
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

        <Pressable
          onPress={() => navigation.navigate("GoalSettings")}
          accessibilityRole="button"
          accessibilityLabel="Open the year goal settings"
          style={({ pressed }) => [styles.AdmitRow, pressed && { opacity: 0.85 }]}
        >
          <View>
            <Text style={styles.AdmitTitle}>Year goal</Text>
            <Text style={styles.AdmitMeta}>{formatGoalDeadline(currentPeriod)}</Text>
          </View>
          <Text style={styles.AdmitAction}>Edit goal</Text>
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

        <View style={styles.SearchRow}>
          <GlowInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search volunteers by name"
            style={styles.SearchInput}
          />
        </View>

        {admin && (
          <View style={styles.FilterRow}>
            <SquishyPressable
              onPress={() => setNeedsOnly((current) => !current)}
              accessibilityRole="button"
              accessibilityLabel="Show only members short of the year goal"
              accessibilityState={{ selected: needsOnly }}
              style={[styles.FilterChip, needsOnly && styles.FilterChipActive]}
              pressedScale={0.94}
            >
              <Text
                style={[styles.FilterChipText, needsOnly && styles.FilterChipTextActive]}
              >
                Needs hours
              </Text>
            </SquishyPressable>

            <Text style={styles.FilterHint}>
              {needsOnly ? "Showing members short of the goal" : "Filter the roster"}
            </Text>
          </View>
        )}

        <YearEndSummaryCard style={styles.YearEndCard} />

        {roster.length === 0 && (
          <EmptyState
            title="No volunteers yet"
            message="Open Admission and share a room code to add the first volunteer to the roster."
            actionLabel="Open admission"
            onAction={() => navigation.navigate("Admit")}
          />
        )}

        {roster.length > 0 && rows.length === 0 && (
          search.length > 0 ? (
            <EmptyState
              title="No volunteers match your search and filters."
              message="Try a different name or clear the filters to see the full roster."
              actionLabel="Clear filters"
              onAction={clearFilters}
            />
          ) : (
            <EmptyState
              title="Everyone met the goal"
              message="No one is short of the year goal right now."
            />
          )
        )}

        {rows.map((member, index) => {
          const goal = progressFor(member.id);

          return (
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

                <View style={styles.RowRight}>
                  <Text style={styles.MemberHours}>
                    <AnimatedNumber value={member.hours} /> hrs
                  </Text>

                  {admin && (
                    <View style={[styles.GoalChip, goal.met && styles.GoalChipMet]}>
                      <Text
                        style={[styles.GoalChipText, goal.met && styles.GoalChipTextMet]}
                      >
                        {goalChipLabel(goal)}
                      </Text>
                    </View>
                  )}
                </View>
              </Pressable>
            </StaggerItem>
          );
        })}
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
    marginTop: 12,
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
    marginTop: 12,
    marginBottom: 12,
  },
  SearchRow: {
    marginBottom: 12,
  },
  SearchInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  FilterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  YearEndCard: {
    marginTop: 0,
    marginBottom: 12,
  },
  FilterChip: {
    borderWidth: 1,
    borderColor: Colors.borderMedium,
    backgroundColor: Colors.surfaceSoft,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  FilterChipActive: {
    backgroundColor: Colors.successSoft,
    borderColor: Colors.successBorder,
  },
  FilterChipText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
  FilterChipTextActive: {
    color: Colors.success,
  },
  FilterHint: {
    color: Colors.secondaryText,
    fontSize: 12,
    flexShrink: 1,
  },
  RowRight: {
    alignItems: "flex-end",
  },
  GoalChip: {
    marginTop: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    backgroundColor: Colors.surfaceSoft,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  GoalChipMet: {
    backgroundColor: Colors.successSoft,
    borderColor: Colors.successBorder,
  },
  GoalChipText: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "700",
  },
  GoalChipTextMet: {
    color: Colors.success,
  },
  SummaryTile: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingVertical: 14,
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
