import React, { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";

import AnimatedNumber from "./AnimatedNumber";
import ProgressBar from "./ProgressBar";
import StatusPill from "./StatusPill";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import {
  formatGoalDeadline,
  formatHours,
  goalPaceHint,
} from "../domain/yearGoal";
import { hapticSoft } from "../utils/haptics";

type Props = {
  /** A tighter card for the My Service breakdown. */
  compact?: boolean;
};

/**
 * The member's year goal: approved hours inside the current period against the
 * organization-wide requirement. It counts up with AnimatedNumber, fills the
 * shared ProgressBar, shows the deadline plainly, and plays one soft haptic
 * when the goal is met.
 */
export default function YearGoalCard({ compact = false }: Props) {
  const { viewerId } = useAppState();
  const { currentPeriod, progressFor } = useYearGoal();
  const progress = progressFor(viewerId);
  const hint = goalPaceHint(progress, currentPeriod);
  const wasMet = useRef<boolean | null>(null);

  useEffect(() => {
    if (wasMet.current === false && progress.met) {
      void hapticSoft();
    }
    wasMet.current = progress.met;
  }, [progress.met]);

  return (
    <View style={[styles.Card, compact && styles.CardCompact]}>
      <View style={styles.HeaderRow}>
        <View style={styles.HeaderText}>
          <Text style={styles.Kicker}>Year goal</Text>
          <Text style={styles.Deadline}>{formatGoalDeadline(currentPeriod)}</Text>
        </View>

        {progress.met && <StatusPill status="goal" />}
      </View>

      <View style={styles.CountRow}>
        <AnimatedNumber value={progress.hours} style={styles.CountNumber} />
        <Text style={styles.CountText}>
          {" "}
          of {formatHours(progress.requiredHours)} hrs
          {progress.met
            ? " · Goal reached"
            : ` · ${formatHours(progress.remaining)} to go`}
        </Text>
      </View>

      <ProgressBar
        value={progress.fraction}
        style={styles.Track}
        fillStyle={[styles.Fill, progress.met && styles.FillMet]}
      />

      <Text style={[styles.Hint, hint.warning && styles.HintWarning]}>
        {hint.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  Card: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  CardCompact: {
    marginTop: 20,
    paddingVertical: 14,
  },
  HeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  HeaderText: {
    flex: 1,
  },
  Kicker: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  Deadline: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 4,
  },
  CountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    marginTop: 14,
  },
  CountNumber: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
  },
  CountText: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
  },
  Track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceTrack,
    marginTop: 10,
    overflow: "hidden",
  },
  Fill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  FillMet: {
    backgroundColor: Colors.success,
  },
  Hint: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  HintWarning: {
    color: Colors.danger,
    fontWeight: "600",
  },
});
