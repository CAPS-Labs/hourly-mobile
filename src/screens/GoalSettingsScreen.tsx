import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import GlowInput from "../components/GlowInput";
import MorphButton from "../components/MorphButton";
import SquishyPressable from "../components/SquishyPressable";
import { useToast } from "../components/Toast";
import { Colors } from "../constants/colors";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import { isAdmin } from "../domain/access";
import {
  formatGoalDeadline,
  formatHours,
  formatPeriodRange,
  periodStatus,
  validateGoalInput,
} from "../domain/yearGoal";
import type { RosterStackParamList } from "../navigation/RosterStack";
import { hapticError, hapticSuccess, hapticTick } from "../utils/haptics";

type Props = NativeStackScreenProps<RosterStackParamList, "GoalSettings">;

/** The edit button keeps its green fill in both states; its label morphs. */
const EDIT_PALETTE = {
  idle: { background: Colors.primary, border: Colors.primary, text: Colors.text },
  active: { background: Colors.success, border: Colors.success, text: Colors.background },
};

/**
 * Admin-only year goal settings: the organization-wide hours requirement and
 * the period's start and end dates. Editing the current period saves it on its
 * own; periods that already passed keep the settings they had.
 */
export default function GoalSettingsScreen({ navigation }: Props) {
  const { viewerRole } = useAppState();
  const { currentPeriod, history, saveCurrentPeriod } = useYearGoal();
  const { showToast } = useToast();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hoursInput, setHoursInput] = useState(
    formatHours(currentPeriod.requiredHours)
  );
  const [startInput, setStartInput] = useState(currentPeriod.startDate);
  const [endInput, setEndInput] = useState(currentPeriod.endDate);
  const [error, setError] = useState<string | null>(null);

  // A save can change the period underneath; refresh the draft when not editing.
  useEffect(() => {
    if (editing) {
      return;
    }

    setHoursInput(formatHours(currentPeriod.requiredHours));
    setStartInput(currentPeriod.startDate);
    setEndInput(currentPeriod.endDate);
  }, [currentPeriod, editing]);

  const back = (
    <Pressable
      onPress={() =>
        navigation.canGoBack()
          ? navigation.goBack()
          : navigation.replace("RosterHome")
      }
      accessibilityRole="button"
      accessibilityLabel="Return to the roster"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Roster</Text>
    </Pressable>
  );

  if (!isAdmin(viewerRole)) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins can change the year goal."
        back={back}
      />
    );
  }

  const status = periodStatus(currentPeriod);
  const statusLabel =
    status === "active"
      ? "Current period"
      : status === "upcoming"
      ? "Starts later"
      : "Period ended";

  const beginEdit = () => {
    setHoursInput(formatHours(currentPeriod.requiredHours));
    setStartInput(currentPeriod.startDate);
    setEndInput(currentPeriod.endDate);
    setError(null);
    setEditing(true);
    void hapticTick();
  };

  const cancelEdit = () => {
    setEditing(false);
    setError(null);
    setHoursInput(formatHours(currentPeriod.requiredHours));
    setStartInput(currentPeriod.startDate);
    setEndInput(currentPeriod.endDate);
    void hapticTick();
  };

  const handlePrimary = async () => {
    if (!editing) {
      beginEdit();
      return;
    }

    if (saving) {
      return;
    }

    const validation = validateGoalInput({
      requiredHours: hoursInput,
      startDate: startInput,
      endDate: endInput,
    });

    if (validation) {
      void hapticError();
      setError(validation);
      return;
    }

    setSaving(true);
    setError(null);

    const message = await saveCurrentPeriod({
      requiredHours: hoursInput,
      startDate: startInput,
      endDate: endInput,
    });

    setSaving(false);

    if (message) {
      void hapticError();
      setError(message);
      return;
    }

    void hapticSuccess();
    setEditing(false);
    showToast("Year goal saved");
  };

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>Year goal</Text>
        <Text style={styles.Subtitle}>
          One requirement for everyone in the organization. Only approved hours inside the period
          count toward it.
        </Text>

        <View style={styles.PreviewCard}>
          <Text style={styles.PreviewKicker}>{statusLabel}</Text>
          <Text style={styles.PreviewDeadline}>{formatGoalDeadline(currentPeriod)}</Text>
          <Text style={styles.PreviewRange}>{formatPeriodRange(currentPeriod)}</Text>
        </View>

        <View style={styles.FormCard}>
          <Text style={styles.FieldLabel}>Required hours</Text>
          {editing ? (
            <GlowInput
              value={hoursInput}
              onChangeText={setHoursInput}
              onFocus={() => void hapticTick()}
              placeholder="30"
              placeholderTextColor={Colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Required hours"
              style={styles.Input}
            />
          ) : (
            <Text style={styles.ValueText}>{formatHours(currentPeriod.requiredHours)} hrs</Text>
          )}

          <Text style={styles.FieldLabel}>Period start</Text>
          {editing ? (
            <GlowInput
              value={startInput}
              onChangeText={setStartInput}
              onFocus={() => void hapticTick()}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Period start date, YYYY-MM-DD"
              style={styles.Input}
            />
          ) : (
            <Text style={styles.ValueText}>{startInput}</Text>
          )}

          <Text style={styles.FieldLabel}>Period end</Text>
          {editing ? (
            <GlowInput
              value={endInput}
              onChangeText={setEndInput}
              onFocus={() => void hapticTick()}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Period end date, YYYY-MM-DD"
              style={styles.Input}
            />
          ) : (
            <Text style={styles.ValueText}>{endInput}</Text>
          )}

          {!!error && <Text style={styles.ErrorText}>{error}</Text>}

          <MorphButton
            disabled={saving}
            onPress={() => void handlePrimary()}
            label={editing ? (saving ? "Saving…" : "Save goal") : "Edit goal"}
            labels={["Edit goal", "Save goal", "Saving…"]}
            active={editing}
            accessibilityRole="button"
            accessibilityLabel={editing ? "Save year goal" : "Edit year goal"}
            style={[styles.PrimaryButton, saving && styles.ButtonDisabled]}
            textStyle={styles.PrimaryButtonText}
            palette={EDIT_PALETTE}
            borderWidth={{ idle: 0, active: 0 }}
            morphWidth={false}
          />

          {editing && (
            <SquishyPressable
              onPress={cancelEdit}
              accessibilityRole="button"
              accessibilityLabel="Cancel editing the year goal"
              style={styles.CancelButton}
            >
              <Text style={styles.CancelText}>Cancel</Text>
            </SquishyPressable>
          )}
        </View>

        <Text style={styles.SectionTitle}>Past periods</Text>

        {history.length === 0 ? (
          <Text style={styles.HistoryEmpty}>
            When the period changes, the old settings stay here so past periods keep their own
            requirement.
          </Text>
        ) : (
          history.map((period) => (
            <View key={period.id} style={styles.HistoryRow}>
              <Text style={styles.HistoryDeadline}>{formatGoalDeadline(period)}</Text>
              <Text style={styles.HistoryRange}>{formatPeriodRange(period)}</Text>
            </View>
          ))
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
  PreviewCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
  },
  PreviewKicker: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  PreviewDeadline: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: "700",
    marginTop: 6,
  },
  PreviewRange: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 6,
  },
  FormCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  FieldLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 4,
    marginBottom: 8,
  },
  ValueText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 16,
  },
  Input: {
    backgroundColor: Colors.surfaceField,
    color: Colors.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.fieldBorder,
    marginBottom: 16,
  },
  ErrorText: {
    color: Colors.danger,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  PrimaryButton: {
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 4,
  },
  PrimaryButtonText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  ButtonDisabled: {
    opacity: 0.6,
  },
  CancelButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
  },
  CancelText: {
    color: Colors.secondaryText,
    fontSize: 14,
    fontWeight: "600",
  },
  SectionTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "600",
    marginTop: 28,
    marginBottom: 12,
  },
  HistoryEmpty: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
  },
  HistoryRow: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  HistoryDeadline: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  HistoryRange: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 4,
  },
});
