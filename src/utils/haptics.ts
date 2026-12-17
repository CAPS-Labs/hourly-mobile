import { AccessibilityInfo, Platform } from "react-native";
import * as Haptics from "expo-haptics";

/**
 * Small wrapper around expo-haptics so every call is safe:
 * - web has no haptics, so every call is a no-op there;
 * - reduced motion turns haptics off, because they are feedback motion for
 *   some people;
 * - the phone's silent mode and system haptic settings are handled by the OS,
 *   which simply does not play the tap; a failed call is swallowed so it never
 *   breaks the action that asked for it.
 */
async function run(feedback: () => Promise<void>): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }

  try {
    if (await AccessibilityInfo.isReduceMotionEnabled()) {
      return;
    }

    await feedback();
  } catch {
    // No vibrator, no permission, or a silenced phone: ignore the failure.
  }
}

/** A light selection tick, for moving one step on a wheel or a tab. */
export function hapticTick(): Promise<void> {
  return run(() => Haptics.selectionAsync());
}

/** A success tap, for a save that worked. */
export function hapticSuccess(): Promise<void> {
  return run(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  );
}

/** A soft tap, for a quiet confirmation such as meeting a goal. */
export function hapticSoft(): Promise<void> {
  return run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

/** An error tap, for a save that failed. */
export function hapticError(): Promise<void> {
  return run(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
  );
}
