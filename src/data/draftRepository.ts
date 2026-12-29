import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Small store for unsaved form drafts, so "Save draft" can bring the person's
 * typing back when the screen reopens. Each draft is validation-checked on
 * read: a corrupt or outdated value is ignored instead of crashing a form.
 */
export type DraftParser<T> = (value: unknown) => T | null;

const PREFIX = "hourly.draft.v1.";

/** One write per draft at a time, so a save cannot land after a clear. */
const writes = new Map<string, Promise<void>>();

function storageKey(key: string) {
  return `${PREFIX}${key}`;
}

function queue(key: string, work: () => Promise<void>): Promise<void> {
  const previous = writes.get(key) ?? Promise.resolve();
  const next = previous.then(work, work);
  writes.set(key, next.then(() => undefined, () => undefined));
  return next;
}

/** Keeps a copy of a value that will not parse before a new draft replaces it. */
async function keepUnreadable(key: string, raw: string) {
  try {
    await AsyncStorage.setItem(`${storageKey(key)}.unreadable.${Date.now()}`, raw);
  } catch {
    // Losing the backup must not block the person from starting a new draft.
  }
}

export const draftRepository = {
  /** Null when nothing is saved, the value is unreadable, or it fails the parser. */
  load: async <T>(key: string, parse: DraftParser<T>): Promise<T | null> => {
    const pending = writes.get(key);
    if (pending) {
      await pending;
    }

    const raw = await AsyncStorage.getItem(storageKey(key));
    if (!raw) {
      return null;
    }

    try {
      return parse(JSON.parse(raw) as unknown);
    } catch {
      await keepUnreadable(key, raw);
      return null;
    }
  },
  save: async (key: string, value: unknown): Promise<void> => {
    const serialized = JSON.stringify(value);
    await queue(key, () => AsyncStorage.setItem(storageKey(key), serialized));
  },
  clear: async (key: string): Promise<void> => {
    await queue(key, () => AsyncStorage.removeItem(storageKey(key)));
  },
};
