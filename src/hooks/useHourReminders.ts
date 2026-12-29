import { useEffect } from "react";
import { AppState as DeviceAppState } from "react-native";

import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import { syncHourReminders } from "../services/hourReminderNotifications";

/**
 * Keeps the phone's scheduled reminders in step with the member's own progress
 * toward the shared year goal, their reminder setting and the clock. Runs
 * whenever one of those changes and when the app comes back to the foreground.
 * On web it does nothing.
 */
export default function useHourReminders(): void {
  const { viewerId, reminderSettings, reminderSettingsReady, calendarReady } = useAppState();
  const { currentPeriod, progressFor, hydrated } = useYearGoal();
  const { enabled, hour, minute } = reminderSettings;
  const ready = calendarReady && reminderSettingsReady && hydrated;

  useEffect(() => {
    if (!ready) {
      return;
    }

    const now = new Date();
    void syncHourReminders({
      userId: viewerId,
      period: currentPeriod,
      progress: progressFor(viewerId, now),
      enabled,
      time: { hour, minute },
      now,
    });
  }, [ready, viewerId, progressFor, currentPeriod, enabled, hour, minute]);

  // Replanning on foreground catches a period end or a new day while the app
  // was in the background.
  useEffect(() => {
    if (!ready) {
      return;
    }

    const subscription = DeviceAppState.addEventListener("change", (state) => {
      if (state === "active") {
        const now = new Date();
        void syncHourReminders({
          userId: viewerId,
          period: currentPeriod,
          progress: progressFor(viewerId, now),
          enabled,
          time: { hour, minute },
          now,
        });
      }
    });

    return () => subscription.remove();
  }, [ready, viewerId, progressFor, currentPeriod, enabled, hour, minute]);
}
