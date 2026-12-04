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
  /** Null the first time the app runs on this device. */
  load: () => Promise<SignUpSnapshot | null>;
  save: (snapshot: SignUpSnapshot) => Promise<void>;
};

const STORAGE_KEY = "hourly.signUps.v1";

export const signUpRepository: SignUpRepository = {
  load: async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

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
  },
  save: async (snapshot) => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  },
};
