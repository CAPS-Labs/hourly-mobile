import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";

import { normalizeCode } from "../domain/codes";
import type { OrganizationRole } from "../types/models";

/**
 * A code an administrator issues for one member, good for one sign-in.
 *
 * The reference design calls this an enrollment grant: POST
 * /v1/enrollment-grants {userId} returns a code read aloud at the door, and
 * redeeming it adds that phone to that account (16.45 rule 8, 16.48 rule 4).
 * There is no server here, so the store is local; it survives a relaunch
 * because the phone that redeems the code may not be the one that issued it.
 */
export type EnrollmentGrant = {
  /** Normalized: no hyphens, with letters the door reads as digits folded. */
  code: string;
  userId: string;
  /** Captured at issue time, so redeeming needs no roster lookup. */
  displayName: string;
  role: OrganizationRole;
  host: string;
  /** Epoch milliseconds. */
  expiresAt: number;
};

/** Short, like the room ticket: it is read aloud and used at the door. */
export const ENROLLMENT_GRANT_MINUTES = 60;

const STORAGE_KEY = "hourly.enrollmentGrants.v1";

/** No I, L, O or U: the entry screen reads those as 1, 1, 0 and V. */
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

/**
 * A code that signs an account in is a credential, so it comes from the
 * platform's cryptographic generator, not Math.random. Bytes at or above the
 * last whole multiple of the alphabet are dropped rather than folded, so every
 * character is equally likely.
 */
async function randomCode(): Promise<string> {
  const limit = Math.floor(256 / ALPHABET.length) * ALPHABET.length;
  let code = "";

  while (code.length < 12) {
    const bytes = await Crypto.getRandomBytesAsync(32);

    for (const byte of bytes) {
      if (byte >= limit) {
        continue;
      }

      code += ALPHABET[byte % ALPHABET.length];

      if (code.length === 12) {
        break;
      }
    }
  }

  return code;
}

/** One operation at a time, so two quick taps cannot read the same store. */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const run = queue.then(operation, operation);

  queue = run.then(
    () => undefined,
    () => undefined
  );

  return run;
}

function isGrant(value: unknown): value is EnrollmentGrant {
  const grant = value as Partial<EnrollmentGrant> | null;

  return Boolean(
    grant &&
      typeof grant.code === "string" &&
      grant.code &&
      typeof grant.userId === "string" &&
      grant.userId &&
      typeof grant.displayName === "string" &&
      typeof grant.host === "string" &&
      typeof grant.expiresAt === "number" &&
      (grant.role === "admin" || grant.role === "member")
  );
}

/** Live grants only: an expired code is worth no more than a used one. */
async function read(): Promise<EnrollmentGrant[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    const now = Date.now();

    return parsed.filter(isGrant).filter((grant) => grant.expiresAt > now);
  } catch {
    // A half-written or hand-edited value is worth less than no codes at all.
    return [];
  }
}

async function write(grants: EnrollmentGrant[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(grants));
}

export const enrollmentGrantRepository = {
  /**
   * A fresh code for this member on this server. Any earlier live code for the
   * same person is dropped, so only the one read out loud is good.
   */
  issue: (input: {
    userId: string;
    displayName: string;
    role: OrganizationRole;
    host: string;
  }): Promise<EnrollmentGrant> =>
    enqueue(async () => {
      const live = await read();
      const taken = new Set(live.map((grant) => grant.code));
      let code = await randomCode();

      while (taken.has(code)) {
        code = await randomCode();
      }

      const grant: EnrollmentGrant = {
        ...input,
        code,
        expiresAt: Date.now() + ENROLLMENT_GRANT_MINUTES * 60_000,
      };

      await write([
        ...live.filter(
          (entry) => !(entry.userId === input.userId && entry.host === input.host)
        ),
        grant,
      ]);

      return grant;
    }),

  /**
   * Takes the code out of the store and hands back the account it names, or
   * null when it was already used, has expired, or belongs to another server.
   */
  redeem: (code: string, host: string): Promise<EnrollmentGrant | null> =>
    enqueue(async () => {
      const normalized = normalizeCode(code);
      const live = await read();
      const match = live.find((grant) => grant.code === normalized && grant.host === host);

      if (!match) {
        return null;
      }

      await write(live.filter((grant) => grant !== match));

      return match;
    }),

  /**
   * Drops every live code for one member. A code carries the role it was made
   * with, so a demotion, promotion or removal has to take the old codes with it
   * rather than let one sign that account back in as it used to be.
   */
  revokeForUser: (userId: string): Promise<void> =>
    enqueue(async () => {
      const live = await read();
      const remaining = live.filter((grant) => grant.userId !== userId);

      if (remaining.length !== live.length) {
        await write(remaining);
      }
    }),
};
