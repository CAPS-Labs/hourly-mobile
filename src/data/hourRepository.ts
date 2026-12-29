import AsyncStorage from "@react-native-async-storage/async-storage";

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
 * that has the same methods and calls `session.host` instead of this store.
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

const STORAGE_KEY = "hourly.hours.v1";

/** Null until the store has been read once; the seeds stand in until then. */
let entries: HourEntry[] | null = null;
/** One read at a time, so two screens asking at once do not both parse it. */
let reading: Promise<HourEntry[]> | null = null;
/** Writes are chained, so an earlier list cannot land after a later one. */
let writes: Promise<void> = Promise.resolve();

function isEntry(value: unknown): value is HourEntry {
  const entry = value as Partial<HourEntry> | null;

  return Boolean(
    entry &&
      typeof entry.id === "number" &&
      typeof entry.userId === "string" &&
      typeof entry.hours === "number" &&
      typeof entry.createdAt === "string"
  );
}

function newestFirst(a: HourEntry, b: HourEntry) {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

/**
 * The stored hours, or the seeds when nothing was ever saved. A rejected read
 * is *not* treated as an empty store: it reaches the caller, so a submission
 * fails instead of writing the seeds over what may still be there.
 */
async function read(): Promise<HourEntry[]> {
  if (entries) {
    return entries;
  }

  if (!reading) {
    reading = (async () => {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);

      if (raw) {
        try {
          const parsed = JSON.parse(raw) as unknown;

          if (Array.isArray(parsed)) {
            entries = parsed.filter(isEntry);
            return entries;
          }
        } catch {
          // Unreadable: the seeds are a usable calendar, and the value stays in
          // storage until the next successful write replaces it.
        }
      }

      entries = [...SEED_HOURS];
      return entries;
    })();

    // A failed read must be retried by the next caller, not cached forever.
    reading.catch(() => {
      reading = null;
    });
  }

  return reading;
}

/**
 * Reads the latest list, applies one change and writes it, all inside the
 * write chain: two calls made close together cannot both build an id from the
 * same list, and the second one sees the first one's entry.
 */
async function commit(
  change: (current: HourEntry[]) => HourEntry[] | null
): Promise<HourEntry[]> {
  const write = async () => {
    const current = await read();
    const next = change(current);

    if (!next) {
      return current;
    }

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    entries = next;
    return next;
  };

  const result = writes.then(write, write);
  // A failed write is the caller's to hear about; the chain moves on.
  writes = result.then(() => undefined, () => undefined);

  return result;
}

export const hourRepository: HourRepository = {
  list: async (userId) => (await read()).filter((entry) => entry.userId === userId).sort(newestFirst),
  listAll: async () => [...(await read())].sort(newestFirst),
  submit: async (userId, input) => {
    // The id comes from the list the write lands on, not from a read before
    // it: two submissions cannot share an id, and the first one cannot vanish.
    const next = await commit((current) => [
      {
        id: current.reduce((max, row) => Math.max(max, row.id), 0) + 1,
        userId,
        ...input,
        createdAt: new Date().toISOString(),
        status: "approved" as const,
      },
      ...current,
    ]);

    // Success is only reported once the entry is on the phone: a cold restart
    // then shows the hours the member was told were saved.
    return next[0];
  },
  removeForUser: async (userId) => {
    await commit((current) =>
      current.some((entry) => entry.userId === userId)
        ? current.filter((entry) => entry.userId !== userId)
        : null
    );
  },
};
