import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Opportunity, Project, ShiftNotice, ShiftSlice } from "../types/models";

/**
 * What one account keeps for itself: the notices written when a shift changed
 * under it. Shifts belong to the audience they are offered to — a project's
 * shifts to the project, organization-wide shifts to the organization — so they
 * are kept in slices every account on this phone reads.
 */
export type SignUpSnapshot = {
  /** Notices for this member, newest first. */
  notices: ShiftNotice[];
  /**
   * Shifts an older version of the app kept in this snapshot. Read once so they
   * can be moved into the slice they belong to; never written back.
   */
  events?: Opportunity[];
  cancelledIds?: number[];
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
   * Shifts made here that belong to no project. They are addressed to every
   * member, so every account reads them; only an admin writes them.
   */
  loadOrgShifts: () => Promise<ShiftSlice>;
  saveOrgShifts: (slice: ShiftSlice) => Promise<void>;
  /**
   * One project's shifts: its own calendar, read by every account that can open
   * the project and written by whoever runs it.
   */
  loadProjectShifts: (projectId: number) => Promise<ShiftSlice>;
  saveProjectShifts: (projectId: number, slice: ShiftSlice) => Promise<void>;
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
/** Attendance is shared, because a shift is. */
const ATTENDANCE_KEY = "hourly.attendance.v1";
/** Projects made here are shared, because a project is. */
const PROJECTS_KEY = "hourly.projects.v1";
/** Organization-wide shifts, addressed to every member. */
const ORG_SHIFTS_KEY = "hourly.orgShifts.v1";

/** One project's shifts, kept with the project they belong to. */
function projectShiftsKey(projectId: number) {
  return `hourly.projectShifts.v1.${projectId}`;
}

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

function emptySlice(): ShiftSlice {
  return { events: [], cancelledIds: [] };
}

/** A slice keeps whatever of its shape is readable; a bad one is simply empty. */
function parseSlice(raw: string | null): ShiftSlice {
  const parsed = raw ? parse(raw) : null;

  return parsed ? { events: parsed.events, cancelledIds: parsed.cancelledIds } : emptySlice();
}

/** A value that will not parse is kept aside before the app starts fresh. */
async function keepUnreadable(key: string, raw: string) {
  // A copy that cannot be written must reach the caller: treating the value as
  // absent is how the only surviving copy gets replaced by an empty one.
  await AsyncStorage.setItem(`${key}.unreadable.${Date.now()}`, raw);
}

/**
 * Reads one account's inbox and writes it back with whatever notices the
 * handler returns. Any shifts an older version left in the same value are kept:
 * only this account's own slices can carry them, so a volunteer's legacy shifts
 * have nowhere else to go until a slice holds them.
 */
async function editInbox(
  userId: string,
  nextNotices: (current: StoredValue | null) => ShiftNotice[]
) {
  const key = storageKey(userId);
  const raw = await AsyncStorage.getItem(key);
  const current = raw ? parse(raw) : null;
  const legacy = current
    ? { events: current.events, cancelledIds: current.cancelledIds }
    : {};

  await AsyncStorage.setItem(
    key,
    JSON.stringify({ ...legacy, notices: nextNotices(current) })
  );
}

/** One write to an inbox at a time, so a second notice cannot read a stale copy. */
const inboxWrites = new Map<string, Promise<void>>();

function queueInbox(userId: string, write: () => Promise<void>): Promise<void> {
  const previous = inboxWrites.get(userId) ?? Promise.resolve();
  const next = previous.then(write, write);

  inboxWrites.set(userId, next.catch(() => undefined));

  return next;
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
  if (value.projects.length > 0) {
    await AsyncStorage.setItem(PROJECTS_KEY, JSON.stringify(value.projects));
  }

  // The calendar and the notices stay with the account that adopts them; only
  // the projects are organization-wide.
  await AsyncStorage.setItem(
    storageKey(userId),
    JSON.stringify({
      events: value.events,
      cancelledIds: value.cancelledIds,
      notices: value.notices,
    })
  );
}

export const signUpRepository: SignUpRepository = {
  load: async (userId) => {
    const key = storageKey(userId);
    const own = await AsyncStorage.getItem(key);

    if (own) {
      const parsed = parse(own);

      if (parsed) {
        return {
          events: parsed.events,
          cancelledIds: parsed.cancelledIds,
          notices: parsed.notices,
        };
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

    return {
      events: parsed.events,
      cancelledIds: parsed.cancelledIds,
      notices: parsed.notices,
    };
  },
  save: async (userId, snapshot) => {
    await editInbox(userId, () => snapshot.notices);
  },
  loadAttendance: async () => parseAttendance(await AsyncStorage.getItem(ATTENDANCE_KEY)),
  saveAttendance: async (attendance) => {
    await AsyncStorage.setItem(ATTENDANCE_KEY, JSON.stringify(attendance));
  },
  loadProjects: async () => parseProjects(await AsyncStorage.getItem(PROJECTS_KEY)),
  saveProjects: async (projects) => {
    await AsyncStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  },
  loadOrgShifts: async () => parseSlice(await AsyncStorage.getItem(ORG_SHIFTS_KEY)),
  saveOrgShifts: async (slice) => {
    await AsyncStorage.setItem(ORG_SHIFTS_KEY, JSON.stringify(slice));
  },
  loadProjectShifts: async (projectId) =>
    parseSlice(await AsyncStorage.getItem(projectShiftsKey(projectId))),
  saveProjectShifts: async (projectId, slice) => {
    await AsyncStorage.setItem(projectShiftsKey(projectId), JSON.stringify(slice));
  },
  addNotices: (userId, notices) => {
    if (notices.length === 0) {
      return Promise.resolve();
    }

    // Read, merge and write inside the inbox's own queue: two notices for the
    // same person must not both read the inbox before either writes.
    return queueInbox(userId, () =>
      editInbox(userId, (current) => {
        // The same notice written twice stays one notice.
        const ids = new Set(notices.map((notice) => notice.id));

        return [
          ...notices,
          ...(current?.notices ?? []).filter((notice) => !ids.has(notice.id)),
        ].slice(0, NOTICE_LIMIT);
      })
    );
  },
};
