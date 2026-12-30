import React, { useEffect, useMemo, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import AnimatedNumber from "./AnimatedNumber";
import StatusPill from "./StatusPill";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import { dateKeyOf } from "../domain/dates";
import {
  approvedHoursByMonth,
  formatGoalDate,
  formatGoalDeadline,
  formatHours,
  goalPaceHint,
  monthInitialLabel,
  periodElapsedFraction,
  periodMonths,
} from "../domain/yearGoal";
import { hapticSoft } from "../utils/haptics";

const RING_SIZE = 108;
const RING_STROKE = 10;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * The member's year goal as a small dashboard: a colored progress ring with
 * the percent complete, the hours left and days left, how goal progress
 * compares with the time already passed, and a month-by-month bar chart of
 * approved hours. It counts up with AnimatedNumber and plays one soft haptic
 * when the goal is met.
 */
export default function YearGoalDashboard() {
  const { viewerId, hoursFor } = useAppState();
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

  const elapsed = periodElapsedFraction(currentPeriod);
  const percent = Math.round(progress.fraction * 100);
  const elapsedPercent = Math.round(elapsed * 100);

  const months = useMemo(() => periodMonths(currentPeriod), [currentPeriod]);
  const monthTotals = useMemo(
    () => approvedHoursByMonth(hoursFor(viewerId), viewerId, currentPeriod),
    [currentPeriod, hoursFor, viewerId]
  );
  const currentMonthKey = dateKeyOf(new Date()).slice(0, 7);

  const monthlyTarget = progress.requiredHours / Math.max(1, months.length);
  const peak = Math.max(
    1,
    monthlyTarget,
    ...months.map((month) => monthTotals[month] ?? 0)
  );

  const ringColor = progress.met ? Colors.successBright : Colors.success;
  const ringOffset = RING_CIRCUMFERENCE * (1 - progress.fraction);

  const timing = progress.met
    ? "Goal reached"
    : `${formatHours(progress.remaining)} hrs to go`;

  const daysLine =
    progress.status === "ended"
      ? `Ended ${formatGoalDate(currentPeriod.endDate)}`
      : progress.status === "upcoming"
      ? `Starts ${formatGoalDate(currentPeriod.startDate)}`
      : `${progress.daysLeft} ${progress.daysLeft === 1 ? "day" : "days"} left`;

  const paceLine = progress.met
    ? "Goal met for this period."
    : progress.fraction >= elapsed
    ? "Ahead of the clock."
    : "Behind the clock.";

  return (
    <View
      style={styles.Card}
      accessible
      accessibilityLabel={`Year goal: ${formatHours(progress.hours)} of ${formatHours(
        progress.requiredHours
      )} hours, ${percent} percent. ${timing}. ${daysLine}.`}
    >
      <View style={styles.HeaderRow}>
        <View style={styles.HeaderText}>
          <Text style={styles.Kicker}>Year goal</Text>
          <Text style={styles.Deadline}>{formatGoalDeadline(currentPeriod)}</Text>
        </View>

        {progress.met && <StatusPill status="goal" />}
      </View>

      <View style={styles.TopRow}>
        <View
          style={styles.RingBox}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={Colors.surfaceTrack}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={ringColor}
              strokeWidth={RING_STROKE}
              strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
              fill="none"
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>

          <View style={styles.RingCenter} pointerEvents="none">
            <AnimatedNumber
              value={percent}
              format={(number) => `${Math.round(number)}%`}
              style={styles.RingPercent}
            />
            <Text style={styles.RingCaption}>of goal</Text>
          </View>
        </View>

        <View style={styles.Stats}>
          <View style={styles.StatLine}>
            <AnimatedNumber
              value={progress.hours}
              format={formatHours}
              style={styles.StatBig}
            />
            <Text style={styles.StatUnit}>
              {" "}
              of {formatHours(progress.requiredHours)} hrs logged
            </Text>
          </View>

          <Text style={[styles.StatSub, progress.met && styles.StatSubMet]}>
            {timing}
          </Text>
          <Text style={styles.StatSub}>{daysLine}</Text>

          <View style={styles.Legend}>
            <View style={styles.LegendItem}>
              <View style={[styles.LegendDot, { backgroundColor: ringColor }]} />
              <Text style={styles.LegendText}>Goal</Text>
            </View>
            <View style={styles.LegendItem}>
              <View style={[styles.LegendDot, styles.LegendDotTime]} />
              <Text style={styles.LegendText}>Time</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.PaceBlock}>
        <View style={styles.PaceRow}>
          <Text style={styles.PaceLabel}>Goal progress</Text>
          <Text style={styles.PaceValue}>{percent}%</Text>
        </View>
        <View style={styles.PaceTrack}>
          <View
            style={[
              styles.PaceFill,
              styles.PaceFillGoal,
              { width: `${percent}%` },
            ]}
          />
        </View>

        <View style={styles.PaceRow}>
          <Text style={styles.PaceLabel}>Time passed</Text>
          <Text style={styles.PaceValue}>{elapsedPercent}%</Text>
        </View>
        <View style={styles.PaceTrack}>
          <View
            style={[
              styles.PaceFill,
              styles.PaceFillTime,
              { width: `${elapsedPercent}%` },
            ]}
          />
        </View>

        <Text style={[styles.PaceNote, !progress.met && progress.fraction < elapsed && styles.PaceNoteBehind]}>
          {paceLine}
        </Text>
      </View>

      <View style={styles.Chart}>
        <View style={styles.ChartHeader}>
          <Text style={styles.ChartTitle}>Hours by month</Text>
          <Text style={styles.ChartTarget}>
            {formatHours(progress.requiredHours)} hrs total
          </Text>
        </View>

        <View style={styles.Bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {months.map((month) => {
            const hours = monthTotals[month] ?? 0;
            const future = month > currentMonthKey;
            const current = month === currentMonthKey;
            const ratio = Math.min(1, hours / peak);
            const started = month <= currentMonthKey;

            return (
              <View key={month} style={styles.BarColumn}>
                <View style={styles.BarTrack}>
                  {started && hours > 0 && (
                    <View
                      style={[
                        styles.BarFill,
                        current && styles.BarFillCurrent,
                        { height: `${Math.max(6, ratio * 100)}%` },
                      ]}
                    />
                  )}
                </View>
                <Text
                  style={[
                    styles.BarLabel,
                    current && styles.BarLabelCurrent,
                    future && styles.BarLabelFuture,
                  ]}
                >
                  {monthInitialLabel(month)}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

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
  TopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 16,
  },
  RingBox: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  RingCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  RingPercent: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
  },
  RingCaption: {
    color: Colors.secondaryText,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginTop: 1,
  },
  Stats: {
    flex: 1,
  },
  StatLine: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
  },
  StatBig: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: "700",
  },
  StatUnit: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
  },
  StatSub: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  StatSubMet: {
    color: Colors.success,
    fontWeight: "600",
  },
  Legend: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  LegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  LegendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  LegendDotTime: {
    backgroundColor: Colors.accentBlue,
  },
  LegendText: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
  },
  PaceBlock: {
    marginTop: 18,
  },
  PaceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: 8,
  },
  PaceLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
  PaceValue: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  PaceTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.surfaceTrack,
    marginTop: 5,
    overflow: "hidden",
  },
  PaceFill: {
    height: 7,
    borderRadius: 4,
  },
  PaceFillGoal: {
    backgroundColor: Colors.success,
  },
  PaceFillTime: {
    backgroundColor: Colors.accentBlue,
  },
  PaceNote: {
    color: Colors.success,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 10,
  },
  PaceNoteBehind: {
    color: Colors.secondaryText,
  },
  Chart: {
    marginTop: 18,
  },
  ChartHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  ChartTitle: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  ChartTarget: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
  },
  Bars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
    marginTop: 10,
  },
  BarColumn: {
    flex: 1,
    alignItems: "center",
  },
  BarTrack: {
    width: "100%",
    height: 56,
    borderRadius: 4,
    backgroundColor: Colors.surfaceFaint,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  BarFill: {
    width: "100%",
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  BarFillCurrent: {
    backgroundColor: Colors.success,
  },
  BarLabel: {
    color: Colors.secondaryText,
    fontSize: 9,
    fontWeight: "600",
    marginTop: 5,
  },
  BarLabelCurrent: {
    color: Colors.text,
  },
  BarLabelFuture: {
    opacity: 0.45,
  },
  Hint: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 14,
  },
  HintWarning: {
    color: Colors.danger,
    fontWeight: "600",
  },
});
