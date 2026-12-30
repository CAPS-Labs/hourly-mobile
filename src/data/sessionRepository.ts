import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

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
 *
 * On iOS and Android the record lives in expo-secure-store (Keychain/Keystore),
 * never in AsyncStorage. The iOS item is device-only: backups and moves to a
 * new phone do not carry the signed-in session with them.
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

/**
 * iOS: available after first unlock on this device only, so a backup or a
 * restored phone does not carry the session. Android uses Keystore-backed
 * storage automatically. No biometric prompt is required, so launch restore
 * and sign-out do not get stuck behind a locked screen.
 */
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

function usesWebFallback() {
  return Platform.OS === "web";
}

/**
 * Removes an old plaintext copy after the secure copy is written. Cleanup is
 * best effort: the secure record is already the source of truth, and a cleanup
 * error must not fail a successful sign-in or restore.
 */
async function removeLegacyAsyncValue() {
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
}

/**
 * expo-secure-store has no web implementation. The web build uses AsyncStorage
 * only as a compatibility fallback; it is not OS-backed secure storage and
 * must not hold production session secrets. Web sign-in must move to
 * HTTP-only, same-site cookies before real authentication is added.
 */
async function readValue(): Promise<string | null> {
  if (usesWebFallback()) {
    return AsyncStorage.getItem(STORAGE_KEY);
  }

  const secure = await SecureStore.getItemAsync(STORAGE_KEY);

  if (secure !== null) {
    await removeLegacyAsyncValue();
    return secure;
  }

  // Older builds kept the record in AsyncStorage. Move it once, and only
  // remove the plaintext copy after the secure write succeeds.
  const legacy = await AsyncStorage.getItem(STORAGE_KEY);

  if (legacy !== null) {
    await SecureStore.setItemAsync(STORAGE_KEY, legacy, SECURE_OPTIONS);
    await removeLegacyAsyncValue();
    return legacy;
  }

  return null;
}

async function writeValue(value: string): Promise<void> {
  if (usesWebFallback()) {
    await AsyncStorage.setItem(STORAGE_KEY, value);
    return;
  }

  await SecureStore.setItemAsync(STORAGE_KEY, value, SECURE_OPTIONS);
  await removeLegacyAsyncValue();
}

/** Writes are chained, so a sign-out cannot land after the sign-in that follows it. */
let pendingWrite: Promise<void> = Promise.resolve();

function write(stored: StoredAuth) {
  const value = JSON.stringify(stored);
  const result = pendingWrite.then(
    () => writeValue(value),
    () => writeValue(value)
  );

  pendingWrite = result.then(
    () => undefined,
    () => undefined
  );

  return result;
}

function isOrganization(value: unknown): boolean {
  const organization = value as { id?: unknown; name?: unknown; slogan?: unknown } | null;

  return Boolean(
    organization &&
      typeof organization.id === "number" &&
      typeof organization.name === "string" &&
      typeof organization.slogan === "string"
  );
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
      typeof session.deviceLabel === "string" &&
      (session.role === "admin" || session.role === "member") &&
      isOrganization(session.organization)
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
      typeof wait.deviceLabel === "string" &&
      typeof wait.expiresAt === "number" &&
      Number.isFinite(wait.expiresAt) &&
      isOrganization(wait.organization) &&
      (wait.role === "admin" || wait.role === "member")
  );
}

export const sessionRepository = {
  /** Null the first time this phone runs, or when nothing usable was stored. */
  load: async (): Promise<StoredAuth | null> => {
    const raw = await readValue();

    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<StoredAuth> | null;

      if (!parsed || typeof parsed !== "object") {
        return null;
      }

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
