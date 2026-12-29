import AsyncStorage from "@react-native-async-storage/async-storage";

import { DEFAULT_YEARLY_GOAL_HOURS } from "../domain/goal";

/**
 * The organization's yearly hours goal, kept on the phone behind the same
 * repository boundary as the rest of the mock data. A future server adapter
 * replaces this file with the same methods.
 */
const STORAGE_KEY = "hourly.yearlyGoal.v1";
export const MAX_YEARLY_GOAL_HOURS = 500;

/** Valid goal values: a positive number of hours up to the limit. */
export function isValidYearlyGoal(hours: number): boolean {
  return Number.isFinite(hours) && hours > 0 && hours <= MAX_YEARLY_GOAL_HOURS;
}

export const organizationGoalRepository = {
  /** The saved goal, or the default when none was saved. */
  load: async (): Promise<number> => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return DEFAULT_YEARLY_GOAL_HOURS;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === "number" && isValidYearlyGoal(parsed)
        ? parsed
        : DEFAULT_YEARLY_GOAL_HOURS;
    } catch {
      return DEFAULT_YEARLY_GOAL_HOURS;
    }
  },

  save: async (hours: number): Promise<void> => {
    if (!isValidYearlyGoal(hours)) {
      throw new Error("Invalid yearly goal.");
    }

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(hours));
  },
};
