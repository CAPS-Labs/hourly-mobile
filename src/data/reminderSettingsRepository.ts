import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ReminderSettings } from "../types/models";

/**
 * A member's reminder choice, kept on their own phone. The app only talks to
 * this store, so a future server adapter can replace it with the same shape.
 * Settings are keyed by member id so one account never reads another's.
 */
const KEY_PREFIX = "hourly.reminders.v1.";

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  hour: 9,
  minute: 0,
};

function storageKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

function isReminderSettings(value: unknown): value is ReminderSettings {
  const settings = value as Partial<ReminderSettings> | null;

  return Boolean(
    settings &&
      typeof settings.enabled === "boolean" &&
      typeof settings.hour === "number" &&
      Number.isInteger(settings.hour) &&
      settings.hour >= 0 &&
      settings.hour <= 23 &&
      typeof settings.minute === "number" &&
      Number.isInteger(settings.minute) &&
      settings.minute >= 0 &&
      settings.minute <= 59
  );
}

export const reminderSettingsRepository = {
  /** The member's saved choice, or the defaults when none was saved. */
  load: async (userId: string): Promise<ReminderSettings> => {
    const raw = await AsyncStorage.getItem(storageKey(userId));

    if (!raw) {
      return DEFAULT_REMINDER_SETTINGS;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      return isReminderSettings(parsed) ? parsed : DEFAULT_REMINDER_SETTINGS;
    } catch {
      return DEFAULT_REMINDER_SETTINGS;
    }
  },

  save: async (userId: string, settings: ReminderSettings): Promise<void> => {
    if (!isReminderSettings(settings)) {
      throw new Error("Invalid reminder settings.");
    }

    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(settings));
  },
};
