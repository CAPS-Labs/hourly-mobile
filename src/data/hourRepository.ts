import { SEED_HOURS } from "./mockData";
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
 * Where the organization's hours live. The app only talks to this interface, so
 * pointing it at an HTTP server later means replacing this file with an adapter
 * that has the same methods and calls `session.host` instead of this array.
 */
export type HourRepository = {
  /** One member's hours, newest first. */
  list: (userId: string) => Promise<HourEntry[]>;
  /** Every member's hours, newest first, for the admin views. */
  listAll: () => Promise<HourEntry[]>;
  /** Stores one entry and returns it the way the store now holds it. */
  submit: (userId: string, input: NewHourEntry) => Promise<HourEntry>;
  /** Forgets every entry one member ever logged, when they leave. */
  removeForUser: (userId: string) => Promise<void>;
};

/**
 * Session-local stand-in for the server. It starts with the seeded hours of the
 * roster and grows as people submit; nothing here outlives the app process.
 */
const entries: HourEntry[] = [...SEED_HOURS];
let nextId = SEED_HOURS.reduce((max, entry) => Math.max(max, entry.id), 0) + 1;

const newestFirst = (a: HourEntry, b: HourEntry) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

export const hourRepository: HourRepository = {
  list: async (userId) => entries.filter((entry) => entry.userId === userId).sort(newestFirst),
  listAll: async () => [...entries].sort(newestFirst),
  submit: async (userId, input) => {
    const entry: HourEntry = {
      id: nextId++,
      userId,
      ...input,
      createdAt: new Date().toISOString(),
    };

    entries.unshift(entry);
    return entry;
  },
  removeForUser: async (userId) => {
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      if (entries[index].userId === userId) {
        entries.splice(index, 1);
      }
    }
  },
};
