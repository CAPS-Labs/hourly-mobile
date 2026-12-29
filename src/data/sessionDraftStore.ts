import type { DraftParser } from "./draftRepository";

/**
 * In-memory drafts for screens whose fields hold sign-in or server details.
 * Those values must not be written to AsyncStorage, so a saved draft lives only
 * until the app process ends.
 */
const drafts = new Map<string, unknown>();

export const sessionDraftStore = {
  load: <T>(key: string, parse: DraftParser<T>): T | null => {
    if (!drafts.has(key)) {
      return null;
    }

    return parse(drafts.get(key));
  },
  save: (key: string, value: unknown): void => {
    drafts.set(key, value);
  },
  clear: (key: string): void => {
    drafts.delete(key);
  },
};
