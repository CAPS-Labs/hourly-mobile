import type { HourEntry } from "../types/models";

/** What a submission carries before the store assigns it an id. */
export type NewHourEntry = {
  hours: number;
  /** Null for work that never became a posted project. */
  projectId: number | null;
  /** Required when `projectId` is null, empty otherwise. */
  projectName: string;
  notes: string;
};

/**
 * Where a member's hours live. The app only talks to this interface, so
 * pointing it at an HTTP server later means replacing this file with an adapter
 * that has the same two methods and calls `session.host` instead of a Map.
 */
export type HourRepository = {
  /** The member's hours, newest first. */
  list: (userId: string) => Promise<HourEntry[]>;
  /** Stores one entry and returns it the way the store now holds it. */
  submit: (userId: string, input: NewHourEntry) => Promise<HourEntry>;
};

/**
 * Session-local stand-in for the server: entries are kept per member so the
 * split by account matches what the server will do, and nothing here outlives
 * the app process.
 */
const byUser = new Map<string, HourEntry[]>();
let nextId = 1;

export const hourRepository: HourRepository = {
  list: async (userId) => [...(byUser.get(userId) ?? [])],
  submit: async (userId, input) => {
    const entry: HourEntry = { id: nextId++, ...input };
    byUser.set(userId, [entry, ...(byUser.get(userId) ?? [])]);
    return entry;
  },
};
