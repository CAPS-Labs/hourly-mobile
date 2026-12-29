import React, { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import ListFilters from "../components/ListFilters";
import type { FilterOption } from "../components/ListFilters";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { useAuth } from "../context/AuthContext";
import { isAdmin } from "../domain/access";
import { loggedAtLabel } from "../domain/dates";
import type { RosterStackParamList } from "../navigation/RosterStack";

type Props = NativeStackScreenProps<RosterStackParamList, "RosterHome">;

const ROSTER_FILTERS: FilterOption[] = [
  { value: "all", label: "All" },
  { value: "admins", label: "Admins" },
  { value: "coordinators", label: "Coordinators" },
  { value: "withHours", label: "Has hours" },
  { value: "noHours", label: "No hours" },
];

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
    yearlyGoalHours,
    setYearlyGoal,
  } = useAppState();
  const { waiting } = useAuth();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [goalVisible, setGoalVisible] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [goalError, setGoalError] = useState<string | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);

  const openGoalEditor = () => {
    setGoalInput(String(yearlyGoalHours));
    setGoalError(null);
    setGoalVisible(true);
  };

  const saveGoal = async () => {
    if (savingGoal) {
      return;
    }

    const hours = Number(goalInput);

    if (!Number.isFinite(hours) || hours <= 0) {
      setGoalError("Enter a number of hours greater than zero.");
      return;
    }

    setSavingGoal(true);
    const error = await setYearlyGoal(hours);
    setSavingGoal(false);

    if (error) {
      setGoalError(error);
      return;
    }

    setGoalVisible(false);
  };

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

  const search = query.trim().toLowerCase();
  const filteredRoster = roster.filter((member) => {
    if (search && !member.name.toLowerCase().includes(search)) {
      return false;
    }

    if (filter === "admins") {
      return member.role === "admin";
    }

    if (filter === "coordinators") {
      return coordinatesSomething(member.id);
    }

    if (filter === "withHours") {
      return member.hours > 0;
    }

    if (filter === "noHours") {
      return member.hours === 0;
    }

    return true;
  });

  const hasFilters = search.length > 0 || filter !== "all";

  const clearFilters = () => {
    setQuery("");
    setFilter("all");
  };

  const header = (
    <>
      <Text style={styles.Title}>Roster</Text>
      <Text style={styles.Subtitle}>
        Everyone serving with {organization.name}, by last name.
      </Text>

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
        onPress={openGoalEditor}
        accessibilityRole="button"
        accessibilityLabel={`Edit the yearly goal of ${yearlyGoalHours} hours per member`}
        style={({ pressed }) => [styles.AdmitRow, pressed && { opacity: 0.85 }]}
      >
        <View>
          <Text style={styles.AdmitTitle}>Year goal</Text>
          <Text style={styles.AdmitMeta}>
            {yearlyGoalHours} hours per member, mid-September to mid-June
          </Text>
        </View>
        <Text style={styles.AdmitAction}>Edit</Text>
      </Pressable>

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

      <ListFilters
        query={query}
        onChangeQuery={setQuery}
        placeholder="Search by name"
        accessibilityLabel="Search volunteers by name"
        options={ROSTER_FILTERS}
        selected={filter}
        onSelect={setFilter}
        style={styles.Filters}
      />
    </>
  );

  return (
    <View style={styles.Screen}>
      <FlatList
        style={styles.List}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        data={filteredRoster}
        keyExtractor={(member) => member.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View>
            <Text style={styles.Empty}>
              {hasFilters
                ? "No volunteers match your search and filters."
                : "No volunteers on the roster yet."}
            </Text>

            {hasFilters && (
              <Pressable
                onPress={clearFilters}
                accessibilityRole="button"
                accessibilityLabel="Clear roster search and filters"
                style={({ pressed }) => [styles.ClearButton, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.ClearButtonText}>Clear filters</Text>
              </Pressable>
            )}
          </View>
        }
        renderItem={({ item: member }) => (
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

            <Text style={styles.MemberHours}>{member.hours} hrs</Text>
          </Pressable>
        )}
      />

      <Modal
        visible={goalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setGoalVisible(false)}
      >
        <View style={styles.Backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setGoalVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Close year goal editor"
          />

          <View style={styles.GoalCard} accessibilityViewIsModal>
            <Text style={styles.GoalLabel}>Year goal</Text>
            <Text style={styles.GoalTitle}>Hours per member</Text>
            <Text style={styles.GoalHint}>
              Members work toward this goal from mid-September to mid-June.
            </Text>

            <TextInput
              value={goalInput}
              onChangeText={setGoalInput}
              keyboardType="numeric"
              keyboardAppearance="dark"
              placeholder="e.g. 30"
              placeholderTextColor="#777"
              accessibilityLabel="Year goal in hours"
              style={styles.GoalInput}
            />

            {!!goalError && (
              <Text style={styles.GoalError} accessibilityLiveRegion="polite">
                {goalError}
              </Text>
            )}

            <Pressable
              onPress={saveGoal}
              disabled={savingGoal}
              accessibilityRole="button"
              accessibilityLabel="Save year goal"
              style={({ pressed }) => [
                styles.GoalSave,
                (pressed || savingGoal) && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.GoalSaveText}>{savingGoal ? "Saving…" : "Save"}</Text>
            </Pressable>

            <Pressable
              onPress={() => setGoalVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel year goal edit"
              style={({ pressed }) => [styles.GoalCancel, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.GoalCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
    marginBottom: 18,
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
  Filters: {
    marginBottom: 14,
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
  Backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  GoalCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#211F1F",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    padding: 22,
  },
  GoalLabel: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  GoalTitle: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginTop: 6,
  },
  GoalHint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  GoalInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    marginTop: 16,
  },
  GoalError: {
    color: "#F0B4B4",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
  GoalSave: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 18,
  },
  GoalSaveText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  GoalCancel: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 10,
  },
  GoalCancelText: {
    color: Colors.secondaryText,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
});
