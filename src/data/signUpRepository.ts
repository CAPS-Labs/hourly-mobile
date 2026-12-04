import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Opportunity, Project, ShiftNotice } from "../types/models";

/**
 * What the device remembers between launches: who is signed up for which
 * event, the notices written when a shift changed under somebody, the shifts
 * that only exist because this device made or changed them, the ids of seeded
 * ones it cancelled, and the projects those shifts name. Everything else still
 * comes from the mock calendar, so a stored record is matched to a seeded event
 * by its id when the app starts.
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
  /**
   * Projects created here that the saved shifts belong to. Without them a
   * saved shift keeps a `projectId` that resolves to nothing — or, worse, to a
   * later project that reuses the number.
   */
  projects?: Project[];
};

/**
 * Where the device's copy of the calendar lives. The app only talks to this
 * interface, so pointing it at the server later means replacing this file with
 * an adapter that has the same methods.
 */
export type SignUpRepository = {
  /** Null the first time this account is on the phone, or when nothing was saved. */
  load: (userId: string) => Promise<SignUpSnapshot | null>;
  save: (userId: string, snapshot: SignUpSnapshot) => Promise<void>;
  /**
   * Who is on which shift, shared by every account on this phone. Attendance is
   * the event's own record, not part of anybody's private calendar: two people
   * on the same phone see the same filled spots.
   */
  loadAttendance: () => Promise<Record<string, string[]>>;
  saveAttendance: (attendance: Record<string, string[]>) => Promise<void>;
  /**
   * Puts a notice in the inbox of the member it is addressed to. The writer is
   * usually somebody else — an admin cancelling a shift — so it cannot go into
   * the writer's own snapshot.
   */
  addNotices: (userId: string, notices: ShiftNotice[]) => Promise<void>;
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
/** Which account adopted the device-wide snapshot, so a second one cannot. */
const MIGRATION_OWNER_KEY = "hourly.signUps.migrationOwner.v1";
/** Attendance is shared, because a shift is. */
const ATTENDANCE_KEY = "hourly.attendance.v1";

/** Enough notices to explain the last few changes, not an archive. */
const NOTICE_LIMIT = 50;

function isProject(value: unknown): value is Project {
  const project = value as Partial<Project> | null;

  return Boolean(
    project &&
      typeof project.id === "number" &&
      typeof project.name === "string" &&
      typeof project.description === "string" &&
      (project.access === "open" || project.access === "request" || project.access === "invite")
  );
}

function parse(raw: string): SignUpSnapshot | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SignUpSnapshot>;

    return {
      signUps: parsed.signUps ?? {},
      notices: parsed.notices ?? [],
      // Older snapshots were written before events were kept with them.
      events: parsed.events ?? [],
      cancelledIds: parsed.cancelledIds ?? [],
      projects: (parsed.projects ?? []).filter(isProject),
    };
  } catch {
    // A half-written or hand-edited value is worth less than a clean start:
    // the calendar still shows the seeded sign-ups rather than crashing.
    return null;
  }
}

function emptySnapshot(): SignUpSnapshot {
  return { signUps: {}, notices: [], events: [], cancelledIds: [], projects: [] };
}

/** A value that will not parse is kept aside before the app starts fresh. */
async function keepUnreadable(key: string, raw: string) {
  await AsyncStorage.setItem(`${key}.unreadable.${Date.now()}`, raw).catch(() => undefined);
}

function parseAttendance(raw: string | null): Record<string, string[]> {
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    const attendance: Record<string, string[]> = {};

    Object.entries(parsed as Record<string, unknown>).forEach(([eventId, ids]) => {
      if (Array.isArray(ids)) {
        attendance[eventId] = ids.filter((id): id is string => typeof id === "string");
      }
    });

    return attendance;
  } catch {
    // Unreadable attendance is no attendance; the calendar's own lists stand in.
    return {};
  }
}

export const signUpRepository: SignUpRepository = {
  load: async (userId) => {
    const key = storageKey(userId);
    const own = await AsyncStorage.getItem(key);

    if (own) {
      const parsed = parse(own);

      if (parsed) {
        return parsed;
      }

      // A corrupt value is not an empty calendar: keep a copy of what was there
      // before the account's next save replaces it, and say "nothing usable".
      await keepUnreadable(key, own);
      return null;
    }

    // The device-wide snapshot belongs to whichever account adopts it first. A
    // record of that account is written before the legacy value goes away, so
    // an exit or a failed write cannot lose it — and a failed removal cannot
    // hand the same calendar to somebody else.
    const owner = await AsyncStorage.getItem(MIGRATION_OWNER_KEY);

    if (owner && owner !== userId) {
      return null;
    }

    const legacy = await AsyncStorage.getItem(LEGACY_KEY);

    if (!legacy) {
      return null;
    }

    const parsed = parse(legacy);

    if (!parsed) {
      await keepUnreadable(LEGACY_KEY, legacy);
      return null;
    }

    await AsyncStorage.setItem(key, JSON.stringify(parsed));
    await AsyncStorage.setItem(MIGRATION_OWNER_KEY, userId);
    await AsyncStorage.removeItem(LEGACY_KEY).catch(() => undefined);

    return parsed;
  },
  save: async (userId, snapshot) => {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(snapshot));
  },
  loadAttendance: async () => parseAttendance(await AsyncStorage.getItem(ATTENDANCE_KEY)),
  saveAttendance: async (attendance) => {
    await AsyncStorage.setItem(ATTENDANCE_KEY, JSON.stringify(attendance));
  },
  addNotices: async (userId, notices) => {
    if (notices.length === 0) {
      return;
    }

    const key = storageKey(userId);
    const raw = await AsyncStorage.getItem(key);
    const snapshot = (raw ? parse(raw) : null) ?? emptySnapshot();
    // The same notice written twice stays one notice.
    const ids = new Set(notices.map((notice) => notice.id));
    const next = [
      ...notices,
      ...snapshot.notices.filter((notice) => !ids.has(notice.id)),
    ].slice(0, NOTICE_LIMIT);

    await AsyncStorage.setItem(key, JSON.stringify({ ...snapshot, notices: next }));
  },
};
