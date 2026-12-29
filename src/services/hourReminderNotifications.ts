import { Platform } from "react-native";

import { planHourReminders } from "../domain/reminders";
import type { ReminderTime } from "../domain/reminders";
import type { GoalProgress } from "../domain/yearGoal";
import type { GoalPeriod } from "../types/models";

/**
 * Schedules local hour-log reminders with expo-notifications. There is no
 * push server and no cloud: every reminder is a dated local notification
 * planned on the phone. Web has no local notifications here, so every call is
 * a no-op there and the UI shows a short note instead.
 *
 * expo-notifications is imported only on phones so the web bundle never loads
 * native notification code.
 */

const REMINDER_DATA_KIND = "hourLogReminder";
const ANDROID_CHANNEL_ID = "hour-log-reminders";

type NotificationsModule = typeof import("expo-notifications");

let notificationsModule: NotificationsModule | null = null;
let handlerReady = false;
let channelReady = false;

async function loadNotifications(): Promise<NotificationsModule | null> {
  if (Platform.OS === "web") {
    return null;
  }

  if (!notificationsModule) {
    try {
      notificationsModule = await import("expo-notifications");
    } catch {
      return null;
    }
  }

  return notificationsModule;
}

async function prepareNotifications(module: NotificationsModule): Promise<void> {
  if (!handlerReady) {
    module.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    handlerReady = true;
  }

  if (Platform.OS === "android" && !channelReady) {
    try {
      await module.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: "Hour log reminders",
        importance: module.AndroidImportance.DEFAULT,
      });
      channelReady = true;
    } catch {
      // Without a channel the default channel is still used; reminders work.
    }
  }
}

/**
 * Asks for notification permission. Call this only when the member turns
 * reminders on, so the prompt follows their choice. Returns false when the
 * phone denied permission or the platform cannot show local notifications.
 */
export async function requestReminderPermission(): Promise<boolean> {
  const module = await loadNotifications();

  if (!module) {
    return false;
  }

  try {
    const current = await module.getPermissionsAsync();

    if (current.status === "granted") {
      return true;
    }

    const requested = await module.requestPermissionsAsync();
    return requested.status === "granted";
  } catch {
    return false;
  }
}

async function cancelOurNotifications(module: NotificationsModule): Promise<void> {
  try {
    const scheduled = await module.getAllScheduledNotificationsAsync();

    await Promise.all(
      scheduled
        .filter((entry) => entry.content.data?.kind === REMINDER_DATA_KIND)
        .map((entry) =>
          module.cancelScheduledNotificationAsync(entry.identifier).catch(() => undefined)
        )
    );
  } catch {
    // Nothing to cancel or the OS refused; the schedule below still runs.
  }
}

/**
 * Rebuilds this phone's hour-log reminders from the member's current progress,
 * goal period, setting and the clock. Old reminders of this kind are removed
 * first, so a met goal, a closed period or a turned-off setting leaves none
 * behind.
 */
export async function syncHourReminders(params: {
  userId: string;
  period: GoalPeriod;
  progress: GoalProgress;
  enabled: boolean;
  time: ReminderTime;
  now?: Date;
}): Promise<void> {
  const module = await loadNotifications();

  if (!module) {
    return;
  }

  if (!params.enabled) {
    await cancelOurNotifications(module);
    return;
  }

  const permission = await module.getPermissionsAsync().catch(() => null);

  if (!permission || permission.status !== "granted") {
    await cancelOurNotifications(module);
    return;
  }

  await prepareNotifications(module);
  await cancelOurNotifications(module);

  const planned = planHourReminders({
    now: params.now ?? new Date(),
    period: params.period,
    progress: params.progress,
    time: params.time,
  });

  for (const reminder of planned) {
    try {
      await module.scheduleNotificationAsync({
        content: {
          title: reminder.title,
          body: reminder.body,
          sound: false,
          data: {
            kind: REMINDER_DATA_KIND,
            userId: params.userId,
            reminder: reminder.kind,
          },
        },
        trigger: {
          type: module.SchedulableTriggerInputTypes.DATE,
          date: reminder.date,
          channelId: ANDROID_CHANNEL_ID,
        },
      });
    } catch {
      // One failed notification must not stop the rest or break the app.
    }
  }
}
