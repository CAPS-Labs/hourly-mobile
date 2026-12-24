import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";

import AccountMenu from "../components/AccountMenu";
import AnimatedNumber from "../components/AnimatedNumber";
import EmptyState from "../components/EmptyState";
import ProgressBar from "../components/ProgressBar";
import SquishyPressable from "../components/SquishyPressable";
import SubmitHoursModal from "../components/SubmitHoursModal";
import YearGoalCard from "../components/YearGoalCard";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import type { HourEntry } from "../types/models";
import { useTabTopPadding } from "../utils/useTabTopPadding";

/**
 * The viewer's own service record: total hours, the submit-hours entry point,
 * and the hours on their record.
 */
export default function MyServiceScreen() {
  const { organization, personalHours, submissions, projects, hoursByProject } = useAppState();
  const [submitVisible, setSubmitVisible] = useState(false);
  const topPadding = useTabTopPadding();

  const projectLabel = (entry: HourEntry) =>
    entry.projectName ||
    projects.find((project) => project.id === entry.projectId)?.name ||
    "No project";

  return (
    <View style={styles.Screen}>
      <TopFadeScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.Content, { paddingTop: topPadding }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.HeaderRow}>
          <View style={styles.HeaderText}>
            <Text style={styles.Title}>My Service</Text>
            <Text style={styles.Subtitle}>Your hours served with {organization.name}.</Text>
          </View>

          <AccountMenu inline />
        </View>

        <View style={styles.HoursTile}>
          <AnimatedNumber value={personalHours} style={styles.HoursValue} />
          <Text style={styles.HoursLabel}>Your Hours</Text>
        </View>

        <SquishyPressable
          onPress={() => setSubmitVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Submit hours"
          style={styles.SubmitButton}
        >
          <Text style={styles.SubmitButtonText}>Submit Hours</Text>
        </SquishyPressable>

        <YearGoalCard compact />

        {hoursByProject.length > 0 && (
          <>
            <Text style={styles.SectionTitle}>By Project</Text>

            <View style={styles.BreakdownCard}>
              {hoursByProject.map((row) => (
                <View key={row.project.id} style={styles.BreakdownRow}>
                  <View style={styles.BreakdownTop}>
                    <Text style={styles.BreakdownName}>{row.project.name}</Text>
                    <Text style={styles.BreakdownHours}>
                      <AnimatedNumber value={row.hours} /> hrs
                    </Text>
                  </View>

                  <ProgressBar
                    value={personalHours > 0 ? row.hours / personalHours : 0}
                    style={styles.BreakdownTrack}
                    fillStyle={styles.BreakdownFill}
                  />
                </View>
              ))}
            </View>
          </>
        )}

        <Text style={styles.SectionTitle}>Your Submissions</Text>

        {submissions.length === 0 ? (
          <EmptyState
            title="No hours yet"
            message="Tap Submit Hours after a shift to add your first entry."
          />
        ) : (
          submissions.map((entry) => (
            <View key={entry.id} style={styles.SubmissionCard}>
              <View style={styles.SubmissionRow}>
                <Text style={styles.SubmissionHours}>{entry.hours} hrs</Text>
                <Text style={styles.SubmissionField}>{projectLabel(entry)}</Text>
              </View>

              {!!entry.notes && <Text style={styles.SubmissionNotes}>{entry.notes}</Text>}
            </View>
          ))
        )}
      </TopFadeScrollView>

      <SubmitHoursModal visible={submitVisible} onClose={() => setSubmitVisible(false)} />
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
  HoursTile: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    paddingVertical: 28,
    alignItems: "center",
    marginTop: 22,
  },
  HoursValue: {
    color: Colors.text,
    fontSize: 44,
    fontWeight: "700",
  },
  HoursLabel: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 6,
  },
  SubmitButton: {
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    shadowColor: Colors.shadow,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  SubmitButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  SectionTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "600",
    marginTop: 32,
    marginBottom: 14,
  },
  BreakdownCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  BreakdownRow: {
    paddingVertical: 8,
  },
  BreakdownTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  BreakdownName: {
    color: Colors.text,
    fontSize: 14,
    flexShrink: 1,
    paddingRight: 12,
  },
  BreakdownHours: {
    color: Colors.secondaryText,
    fontSize: 13,
    fontWeight: "600",
  },
  BreakdownTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceTrack,
    marginTop: 6,
    overflow: "hidden",
  },
  BreakdownFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  SubmissionCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  SubmissionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  SubmissionHours: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  SubmissionField: {
    color: Colors.secondaryText,
    fontSize: 13,
    flexShrink: 1,
  },
  SubmissionNotes: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 6,
  },
});
