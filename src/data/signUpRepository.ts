import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Opportunity, ShiftNotice } from "../types/models";

/**
 * What the device remembers between launches: who is signed up for which
 * event, the notices written when a shift changed under somebody, the shifts
 * that only exist because this device made or changed them, and the ids of
 * seeded ones it cancelled. Everything else still comes from the mock
 * calendar, so a stored record is matched to a seeded event by its id when the
 * app starts.
 */
export type SignUpSnapshot = {
  /** Opportunity id -> the member ids signed up, the whole record of who is in. */
  signUps: Record<string, string[]>;
  /** Notices for members, newest first. */
  notices: ShiftNotice[];
  /**
   * Shifts created or edited here, whole. Without them a shift made in a
   * session would vanish on the next launch and leave its sign-ups orphaned.
   */
  events: Opportunity[];
  /** Ids of seeded shifts taken off the calendar here. An id is enough. */
  cancelledIds: number[];
};

/**
 * Where the device's copy of the calendar lives. The app only talks to this
 * interface, so pointing it at the server later means replacing this file with
 * an adapter that has the same two methods.
 */
export type SignUpRepository = {
  /** Null the first time this account is on the phone, or when nothing was saved. */
  load: (userId: string) => Promise<SignUpSnapshot | null>;
  save: (userId: string, snapshot: SignUpSnapshot) => Promise<void>;
};

/** One calendar per account: a phone handed to a colleague starts clean. */
function storageKey(userId: string) {
  return `hourly.signUps.v1.${userId}`;
}

/**
 * Before the calendar was kept per account it was one device-wide value. The
 * first account to sign in after that change adopts it, so the shifts and
 * sign-ups already on the phone are not lost.
 */
const LEGACY_KEY = "hourly.signUps.v1";

function parse(raw: string): SignUpSnapshot | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SignUpSnapshot>;

    return {
      signUps: parsed.signUps ?? {},
      notices: parsed.notices ?? [],
      // Older snapshots were written before events were kept with them.
      events: parsed.events ?? [],
      cancelledIds: parsed.cancelledIds ?? [],
    };
  } catch {
    // A half-written or hand-edited value is worth less than a clean start:
    // the calendar still shows the seeded sign-ups rather than crashing.
    return null;
  }
}

export const signUpRepository: SignUpRepository = {
  load: async (userId) => {
    const own = await AsyncStorage.getItem(storageKey(userId));

    if (own) {
      return parse(own);
    }

    const legacy = await AsyncStorage.getItem(LEGACY_KEY);

    if (!legacy) {
      return null;
    }

    // Adopted once, so a second account on this phone does not inherit it.
    await AsyncStorage.removeItem(LEGACY_KEY).catch(() => undefined);

    return parse(legacy);
  },
  save: async (userId, snapshot) => {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(snapshot));
  },
};
