import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";

import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import { isAdmin } from "../domain/access";
import {
  formatGoalDeadline,
  formatHours,
  isCloseToGoal,
  isYearEndWindow,
} from "../domain/yearGoal";

/**
 * Admin-only year-end summary shown in the last two months of the period and
 * after it ends: who met the goal, who is close, and who is short. It lives on
 * the Roster tab with the other admin goal tools.
 */
export default function YearEndSummaryCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const { roster, viewerRole, viewerId } = useAppState();
  const { currentPeriod, progressFor } = useYearGoal();

  if (!isAdmin(viewerRole)) {
    return null;
  }

  const viewerProgress = progressFor(viewerId);

  if (!isYearEndWindow(viewerProgress)) {
    return null;
  }

  const rows = roster.map((member) => ({
    name: member.name,
    progress: progressFor(member.id),
  }));
  const met = rows.filter((row) => row.progress.met);
  const close = rows.filter(
    (row) => !row.progress.met && isCloseToGoal(row.progress)
  );
  const short = rows.filter(
    (row) => !row.progress.met && !isCloseToGoal(row.progress)
  );

  const timing =
    viewerProgress.status === "ended"
      ? `Ended ${currentPeriod.endDate}`
      : `${viewerProgress.daysLeft} ${viewerProgress.daysLeft === 1 ? "day" : "days"} left`;

  return (
    <View style={[styles.Card, style]}>
      <View style={styles.HeaderRow}>
        <View style={styles.HeaderText}>
          <Text style={styles.Title}>Year-end summary</Text>
          <Text style={styles.Subtitle}>
            {formatGoalDeadline(currentPeriod)} · {timing}
          </Text>
        </View>
      </View>

      <SummaryGroup
        label="Met the goal"
        names={met.map((row) => row.name)}
        tone="success"
      />
      <SummaryGroup
        label="Close"
        names={close.map(
          (row) =>
            `${row.name} (${formatHours(row.progress.shortfall)} ${
              row.progress.shortfall === 1 ? "hr" : "hrs"
            } short)`
        )}
        tone="neutral"
      />
      <SummaryGroup
        label="Short"
        names={short.map(
          (row) =>
            `${row.name} (${formatHours(row.progress.shortfall)} ${
              row.progress.shortfall === 1 ? "hr" : "hrs"
            } short)`
        )}
        tone="warning"
      />
    </View>
  );
}

function SummaryGroup({
  label,
  names,
  tone,
}: {
  label: string;
  names: string[];
  tone: "success" | "neutral" | "warning";
}) {
  return (
    <View style={styles.Group}>
      <View style={styles.GroupHeader}>
        <Text style={styles.GroupLabel}>{label}</Text>
        <Text
          style={[
            styles.GroupCount,
            tone === "success" && styles.GroupCountSuccess,
            tone === "warning" && styles.GroupCountWarning,
          ]}
        >
          {names.length}
        </Text>
      </View>
      <Text style={styles.GroupNames}>
        {names.length > 0 ? names.join(", ") : "None"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  Card: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 20,
  },
  HeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  HeaderText: {
    flex: 1,
  },
  Title: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  Group: {
    marginTop: 12,
  },
  GroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  GroupLabel: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  GroupCount: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  GroupCountSuccess: {
    color: Colors.success,
  },
  GroupCountWarning: {
    color: Colors.danger,
  },
  GroupNames: {
    color: Colors.text,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
});
