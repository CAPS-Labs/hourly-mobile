import { useEffect } from "react";
import { AppState as DeviceAppState } from "react-native";

import { useAppState } from "../context/AppStateContext";
import { syncHourReminders } from "../services/hourReminderNotifications";

/**
 * Keeps the phone's scheduled reminders in step with the member's own state:
 * hours, goal, setting and the clock. Runs whenever one of those changes and
 * when the app comes back to the foreground. On web it does nothing.
 */
export default function useHourReminders(): void {
  const {
    viewerId,
    personalHours,
    yearlyGoalHours,
    yearlyGoalReady,
    reminderSettings,
    reminderSettingsReady,
    calendarReady,
  } = useAppState();
  const { enabled, hour, minute } = reminderSettings;
  const ready = calendarReady && yearlyGoalReady && reminderSettingsReady;

  useEffect(() => {
    if (!ready) {
      return;
    }

    void syncHourReminders({
      userId: viewerId,
      hours: personalHours,
      goalHours: yearlyGoalHours,
      enabled,
      time: { hour, minute },
    });
  }, [ready, viewerId, personalHours, yearlyGoalHours, enabled, hour, minute]);

  // Replanning on foreground catches a period end or a new day while the app
  // was in the background.
  useEffect(() => {
    if (!ready) {
      return;
    }

    const subscription = DeviceAppState.addEventListener("change", (state) => {
      if (state === "active") {
        void syncHourReminders({
          userId: viewerId,
          hours: personalHours,
          goalHours: yearlyGoalHours,
          enabled,
          time: { hour, minute },
        });
      }
    });

    return () => subscription.remove();
  }, [ready, viewerId, personalHours, yearlyGoalHours, enabled, hour, minute]);
}
