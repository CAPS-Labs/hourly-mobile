import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { Colors } from "../constants/colors";
import SheetModal from "./SheetModal";
import SquishyPressable from "./SquishyPressable";
import { eventWhenLabel } from "../domain/dates";
import { hapticSuccess } from "../utils/haptics";
import type { Opportunity } from "../types/models";

type Props = {
  /** The shifts already in the way, or null when there is nothing to ask. */
  conflicts: Opportunity[] | null;
  /** The shift being joined, so the question can name it. */
  joining: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Two commitments at the same time is usually a mistake, not a decision. This
 * asks once, names what is in the way, and then does what the member says — the
 * app never refuses a sign-up over it. The confirm button briefly pops and
 * turns green before the dialog closes.
 */
export default function SignUpConflictModal({
  conflicts,
  joining,
  onCancel,
  onConfirm,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [shownConflicts, setShownConflicts] = useState<Opportunity[]>(conflicts ?? []);
  const [confirmed, setConfirmed] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    setConfirmed(false);
    if (conflicts) {
      setShownConflicts(conflicts);
    }
  }, [conflicts]);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    },
    []
  );

  const visibleConflicts = conflicts ?? shownConflicts;

  const handleCancel = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    setConfirmed(false);
    onCancel();
  };

  const handleConfirm = () => {
    if (!conflicts || confirmed) {
      return;
    }

    void hapticSuccess();

    if (reduceMotion) {
      onConfirm();
      return;
    }

    setConfirmed(true);
    setPopKey((key) => key + 1);
    timer.current = setTimeout(() => {
      timer.current = null;
      onConfirm();
    }, 160);
  };

  return (
    <SheetModal
      visible={!!conflicts}
      onRequestClose={handleCancel}
      containerStyle={styles.Backdrop}
      sheetStyle={styles.Card}
    >
      <Text style={styles.Title}>You are already busy then</Text>
      <Text style={styles.Body}>
        {`“${joining}” overlaps with ${
          visibleConflicts.length === 1 ? "a shift" : "shifts"
        } you are already signed up for:`}
      </Text>

      {visibleConflicts.map((conflict) => (
        <View key={conflict.id} style={styles.Conflict}>
          <Text style={styles.ConflictTitle}>{conflict.title}</Text>
          <Text style={styles.ConflictWhen}>
            {eventWhenLabel(conflict.startsAt, conflict.endsAt)}
          </Text>
        </View>
      ))}

      <SquishyPressable
        disabled={confirmed}
        onPress={handleConfirm}
        accessibilityRole="button"
        accessibilityLabel={`Sign up for ${joining} despite the schedule conflict`}
        style={[styles.Confirm, confirmed && styles.ConfirmSuccess]}
        popKey={popKey}
      >
        <Text style={[styles.ConfirmText, confirmed && styles.ConfirmSuccessText]}>
          Sign up anyway
        </Text>
      </SquishyPressable>

      <SquishyPressable
        onPress={handleCancel}
        accessibilityRole="button"
        accessibilityLabel="Cancel sign-up and keep my current schedule"
        style={styles.Cancel}
      >
        <Text style={styles.CancelText}>Keep my schedule</Text>
      </SquishyPressable>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  Backdrop: {
    flex: 1,
    backgroundColor: Colors.backdropStrong,
    padding: 24,
    justifyContent: "center",
  },
  Card: {
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 20,
    padding: 20,
  },
  Title: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  Body: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 14,
  },
  Conflict: {
    backgroundColor: Colors.surfaceSoft,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  ConflictTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  ConflictWhen: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 3,
  },
  Confirm: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 10,
  },
  ConfirmSuccess: {
    backgroundColor: Colors.success,
  },
  ConfirmText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  ConfirmSuccessText: {
    color: Colors.background,
  },
  Cancel: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  CancelText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
});
