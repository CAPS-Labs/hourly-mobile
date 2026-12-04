import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Opportunity, Project, ShiftNotice } from "../types/models";

/**
 * What one account remembers between launches: the notices written when a
 * shift changed under it. Nothing else is private — the calendar, its
 * cancellations, who is on each shift and the projects made here are the
 * organization's records, kept in shared stores so two accounts on the same
 * phone cannot disagree about them.
 */
export type SignUpSnapshot = {
  /** Notices for this member, newest first. */
  notices: ShiftNotice[];
};

/** The organization's calendar: shifts made or edited here, and cancellations. */
export type CalendarSnapshot = {
  /**
   * Shifts created or edited here, whole. Without them a shift made in a
   * session would vanish on the next launch and leave its sign-ups orphaned.
   */
  events: Opportunity[];
  /** Ids of seeded shifts taken off the calendar here. An id is enough. */
  cancelledIds: number[];
};

/**
 * Where the phone's copy of the organization lives. The app only talks to this
 * interface, so pointing it at the server later means replacing this file with
 * an adapter that has the same methods.
 */
export type SignUpRepository = {
  /** Null the first time this account is on the phone, or nothing was saved. */
  load: (userId: string) => Promise<SignUpSnapshot | null>;
  save: (userId: string, snapshot: SignUpSnapshot) => Promise<void>;
  /** Shifts made, edited or cancelled on this phone, shared by every account. */
  loadCalendar: () => Promise<CalendarSnapshot>;
  saveCalendar: (snapshot: CalendarSnapshot) => Promise<void>;
  /**
   * Who is on which shift, shared by every account on this phone. Attendance is
   * the event's own record, not part of anybody's private calendar: two people
   * on the same phone see the same filled spots.
   */
  loadAttendance: () => Promise<Record<string, string[]>>;
  saveAttendance: (attendance: Record<string, string[]>) => Promise<void>;
  /**
   * Projects made on this phone. A project is organization-wide, so it is kept
   * where every account can find it: otherwise a shift saved here would open
   * under a project name only its author's account has.
   */
  loadProjects: () => Promise<Project[]>;
  saveProjects: (projects: Project[]) => Promise<void>;
  /**
   * Puts a notice in the inbox of the member it is addressed to. The writer is
   * usually somebody else — an admin cancelling a shift — so it cannot go into
   * the writer's own snapshot.
   */
  addNotices: (userId: string, notices: ShiftNotice[]) => Promise<void>;
};

/** One inbox per account: a phone handed to a colleague starts clean. */
function storageKey(userId: string) {
  return `hourly.signUps.v1.${userId}`;
}

/**
 * Before the inbox was kept per account it was one device-wide value. The
 * first account to sign in after that change adopts it, so the shifts already
 * on the phone are not lost.
 */
const LEGACY_KEY = "hourly.signUps.v1";
/** Which account adopted the device-wide value, so a second one cannot. */
const MIGRATION_OWNER_KEY = "hourly.signUps.migrationOwner.v1";
/** The organization's calendar, shared because a shift is. */
const CALENDAR_KEY = "hourly.calendar.v1";
/** Attendance is shared, because a shift is. */
const ATTENDANCE_KEY = "hourly.attendance.v1";
/** Projects made here are shared, because a project is. */
const PROJECTS_KEY = "hourly.projects.v1";

/** Enough notices to explain the last few changes, not an archive. */
const NOTICE_LIMIT = 50;

type StoredValue = {
  notices: ShiftNotice[];
  events: Opportunity[];
  cancelledIds: number[];
  projects: Project[];
};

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

/** Reads any shape this key has had: an inbox, or an older whole calendar. */
function parse(raw: string): StoredValue | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StoredValue>;

    return {
      notices: parsed.notices ?? [],
      // Older snapshots were written before events were kept with them.
      events: parsed.events ?? [],
      cancelledIds: parsed.cancelledIds ?? [],
      projects: (parsed.projects ?? []).filter(isProject),
    };
  } catch {
    // A half-written or hand-edited value is worth less than a clean start.
    return null;
  }
}

function emptySnapshot(): SignUpSnapshot {
  return { notices: [] };
}

function emptyCalendar(): CalendarSnapshot {
  return { events: [], cancelledIds: [] };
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

function parseProjects(raw: string | null): Project[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as unknown;

    return Array.isArray(parsed) ? parsed.filter(isProject) : [];
  } catch {
    // Unreadable projects leave the seeded list as the whole list.
    return [];
  }
}

/** Writes what an old whole-calendar value held into the stores that now own it. */
async function adopt(value: StoredValue, userId: string) {
  await AsyncStorage.setItem(
    CALENDAR_KEY,
    JSON.stringify({ events: value.events, cancelledIds: value.cancelledIds })
  );

  if (value.projects.length > 0) {
    await AsyncStorage.setItem(PROJECTS_KEY, JSON.stringify(value.projects));
  }

  await AsyncStorage.setItem(storageKey(userId), JSON.stringify({ notices: value.notices }));
}

export const signUpRepository: SignUpRepository = {
  load: async (userId) => {
    const key = storageKey(userId);
    const own = await AsyncStorage.getItem(key);

    if (own) {
      const parsed = parse(own);

      if (parsed) {
        return { notices: parsed.notices };
      }

      // A corrupt inbox is not an empty one: keep a copy of what was there
      // before the account's next save replaces it, and say "nothing usable".
      await keepUnreadable(key, own);
      return null;
    }

    // The device-wide value belongs to whichever account adopts it first. The
    // shared stores are written before the legacy value goes away, so an exit
    // or a failed write cannot lose it — and a failed removal cannot hand the
    // same calendar to somebody else.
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

    await adopt(parsed, userId);
    await AsyncStorage.setItem(MIGRATION_OWNER_KEY, userId);
    await AsyncStorage.removeItem(LEGACY_KEY).catch(() => undefined);

    return { notices: parsed.notices };
  },
  save: async (userId, snapshot) => {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(snapshot));
  },
  loadCalendar: async () => {
    const raw = await AsyncStorage.getItem(CALENDAR_KEY);

    if (!raw) {
      return emptyCalendar();
    }

    const parsed = parse(raw);

    return parsed ? { events: parsed.events, cancelledIds: parsed.cancelledIds } : emptyCalendar();
  },
  saveCalendar: async (snapshot) => {
    await AsyncStorage.setItem(CALENDAR_KEY, JSON.stringify(snapshot));
  },
  loadAttendance: async () => parseAttendance(await AsyncStorage.getItem(ATTENDANCE_KEY)),
  saveAttendance: async (attendance) => {
    await AsyncStorage.setItem(ATTENDANCE_KEY, JSON.stringify(attendance));
  },
  loadProjects: async () => parseProjects(await AsyncStorage.getItem(PROJECTS_KEY)),
  saveProjects: async (projects) => {
    await AsyncStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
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
