import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Member } from "../types/models";

/**
 * The roster the admin manages, kept on this phone. The seeded members come
 * from mockData; this store holds role changes and the people approved on the
 * admit screen, so an approved volunteer is still on the roster after a
 * relaunch. A real server owns this list.
 */
const STORAGE_KEY = "hourly.roster.v1";

/** A saved roster that cannot be read, kept apart from a missing one. */
export class RosterUnreadableError extends Error {
  constructor() {
    super("The saved roster could not be read.");
    this.name = "RosterUnreadableError";
  }
}

/**
 * Moves an unreadable value to a backup key. The copy must succeed before the
 * live key is cleared: a failed copy leaves the only surviving data in place.
 */
async function setAsideUnreadable(raw: string): Promise<void> {
  await AsyncStorage.setItem(`${STORAGE_KEY}.unreadable.${Date.now()}`, raw);
  await AsyncStorage.removeItem(STORAGE_KEY);
}

function isMember(value: unknown): value is Member {
  const member = value as Partial<Member> | null;

  return Boolean(
    member &&
      typeof member.id === "string" &&
      member.id &&
      typeof member.name === "string" &&
      member.name &&
      (member.role === "admin" || member.role === "member") &&
      Object.keys(member).length === 3
  );
}

export const rosterRepository = {
  /**
   * The saved roster, or null when this phone has never saved one. An empty
   * list is a saved roster too: an admin may have removed everybody listed.
   */
  load: async (): Promise<Member[] | null> => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      await setAsideUnreadable(raw);
      throw new RosterUnreadableError();
    }

    if (!Array.isArray(parsed)) {
      await setAsideUnreadable(raw);
      throw new RosterUnreadableError();
    }

    return parsed.filter(isMember);
  },

  save: async (members: Member[]): Promise<void> => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(members));
  },
};
