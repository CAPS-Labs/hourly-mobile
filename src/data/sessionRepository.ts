import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AuthSession, PendingWait } from "../context/AuthContext";

/**
 * What the phone remembers between launches about being signed in.
 *
 * The reference design keeps a 30-minute access token and a single-use,
 * rotating refresh token in Keychain/Keystore, refreshes on foreground, and
 * ends a session with DELETE /v1/auth/sessions/{id}. This build has no server
 * to refresh against, so one durable record stands in for that pair: it
 * survives a relaunch, and signing out drops it exactly as ending the session
 * would. A request still waiting on an administrator is kept with it, so the
 * Waiting screen can be closed and reopened without registering again.
 * Pointing this file at real tokens is the whole change the rest of the app
 * needs; the two methods below are its only surface.
 */
export type StoredAuth = {
  /** The server the phone was last connected to. Kept after signing out. */
  host: string | null;
  /** Null once the session has ended; the next launch then asks for a code. */
  session: AuthSession | null;
  /** A registration still waiting on an administrator, if there is one. */
  pending: PendingWait | null;
};

const STORAGE_KEY = "hourly.session.v1";

/** Writes are chained, so a sign-out cannot land after the sign-in that follows it. */
let pendingWrite: Promise<void> = Promise.resolve();

function write(stored: StoredAuth) {
  const value = JSON.stringify(stored);

  pendingWrite = pendingWrite.then(
    () => AsyncStorage.setItem(STORAGE_KEY, value),
    () => AsyncStorage.setItem(STORAGE_KEY, value)
  );

  return pendingWrite;
}

/** Only a record with the fields the tabs read is worth restoring. */
function isSession(value: unknown): value is AuthSession {
  const session = value as Partial<AuthSession> | null;

  return Boolean(
    session &&
      typeof session.userId === "string" &&
      session.userId &&
      typeof session.displayName === "string" &&
      typeof session.host === "string" &&
      session.organization
  );
}

/** A pending request is only worth resuming while it still names an account. */
function isPending(value: unknown): value is PendingWait {
  const wait = value as Partial<PendingWait> | null;

  return Boolean(
    wait &&
      typeof wait.requestId === "string" &&
      wait.requestId &&
      typeof wait.userId === "string" &&
      wait.userId &&
      typeof wait.displayName === "string" &&
      typeof wait.host === "string" &&
      typeof wait.expiresAt === "number" &&
      wait.organization &&
      (wait.role === "admin" || wait.role === "member")
  );
}

export const sessionRepository = {
  /** Null the first time this phone runs, or when nothing usable was stored. */
  load: async (): Promise<StoredAuth | null> => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<StoredAuth>;

      return {
        host: typeof parsed.host === "string" ? parsed.host : null,
        session: isSession(parsed.session) ? parsed.session : null,
        pending: isPending(parsed.pending) ? parsed.pending : null,
      };
    } catch {
      // A half-written or hand-edited value is worth less than a clean start.
      return null;
    }
  },
  save: write,
};
