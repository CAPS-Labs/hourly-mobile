import AsyncStorage from "@react-native-async-storage/async-storage";

import { calendarYearPeriod, isValidDateKey } from "../domain/yearGoal";
import type { GoalPeriod, YearGoalSettings } from "../types/models";

/**
 * The organization-wide year goal, kept on this phone with the rest of the
 * app data. The current period is what every member owes; `history` keeps
 * earlier periods with the settings they had, so editing the current one never
 * rewrites a past one.
 */
const STORAGE_KEY = "hourly.yearGoal.v1";

function isPeriod(value: unknown): value is GoalPeriod {
  const period = value as Partial<GoalPeriod> | null;

  return Boolean(
    period &&
      typeof period.id === "string" &&
      period.id &&
      typeof period.startDate === "string" &&
      typeof period.endDate === "string" &&
      isValidDateKey(period.startDate) &&
      isValidDateKey(period.endDate) &&
      period.endDate > period.startDate &&
      typeof period.requiredHours === "number" &&
      Number.isFinite(period.requiredHours) &&
      period.requiredHours > 0
  );
}

function isSettings(value: unknown): value is YearGoalSettings {
  const settings = value as Partial<YearGoalSettings> | null;

  return Boolean(
    settings &&
      isPeriod(settings.current) &&
      Array.isArray(settings.history) &&
      settings.history.every(isPeriod)
  );
}

/** The goal settings every launch starts from before an admin edits them. */
export function defaultGoalSettings(now: Date = new Date()): YearGoalSettings {
  return {
    current: calendarYearPeriod(now.getFullYear()),
    history: [],
  };
}

export const yearGoalRepository = {
  /** Saved settings, or the calendar-year default when none were saved. */
  load: async (): Promise<YearGoalSettings> => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;

        if (isSettings(parsed)) {
          return {
            current: parsed.current,
            history: parsed.history.filter((period) => period.id !== parsed.current.id),
          };
        }
      } catch {
        // Unreadable: fall back to the default. The next save replaces it.
      }
    }

    return defaultGoalSettings();
  },

  save: async (settings: YearGoalSettings): Promise<void> => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  },
};
