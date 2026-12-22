import AsyncStorage from "@react-native-async-storage/async-storage";

import { normalizeCode } from "../domain/codes";
import { enrollmentGrantRepository } from "./enrollmentGrantRepository";
import { CURRENT_USER_ID, MEMBERS } from "./mockData";
import type { OrganizationRole } from "../types/models";

/**
 * Stand-in for the server's side of enrollment and sign-in, the way mockData
 * stands in for projects and hours. Everything here is session-local.
 */

/**
 * The member an enrollment code belongs to. The role is the server's stored
 * one, not something the app or the person registering can choose.
 */
export const MOCK_MEMBER = {
  /**
   * The administrator's own phone, enrolled before this build: the code stands
   * in for that device so a fresh install can reach the admin views. A code an
   * administrator issues for somebody else is single use and short lived; this
   * one is neither, the way an already signed-in phone is not re-enrolled.
   */
  code: "GARDEN-TEAM-27",
  displayName: "Peter Schmidt",
  role: "admin" as const,
};

/**
 * A second account the stand-in server accepts a code for, so the views a
 * project coordinator gets and the ones they must not get can be walked
 * without an admin promoting somebody first. This person is on the roster in
 * mockData and runs Sports Events there; their role stays "member".
 */
export const MOCK_COORDINATOR = {
  code: "SPORTS-COACH-1",
  userId: "0004",
  displayName: "Justice Pepper",
  role: "member" as const,
};

/**
 * How many foreground polls the stand-in server takes to decide a request.
 * Real approval is a person tapping on another device; two polls keeps the
 * waiting screen demonstrable without pretending it is instant.
 */
export const MOCK_POLLS_BEFORE_DECISION = 2;

/** How long a join request stays open. */
export const MOCK_JOIN_REQUEST_HOURS = 24;

/** The high-water mark of the ids handed out on this phone. */
const MEMBER_COUNTER_KEY = "hourly.memberCounter.v1";

/** The first free number after the roll the app ships with. */
function firstFreeNumber() {
  return MEMBERS.reduce((max, member) => Math.max(max, Number(member.id)), 0) + 1;
}

/** The account a redeemed enrollment code names. */
export type MockEnrollmentAccount = {
  userId: string;
  displayName: string;
  role: OrganizationRole;
  host: string;
};

/**
 * The stand-in server's enrollment door, the same for a typed code and a
 * scanned QR: both arrive here as the code plus the host the phone confirmed
 * (C2). Seeded phones are already enrolled; any other code must be a live
 * single-use grant issued for that host. Returns null when the code cannot be
 * used, so the caller gives one message covering spent, expired and unknown.
 */
export async function redeemMockEnrollment(
  rawCode: string,
  host: string
): Promise<MockEnrollmentAccount | null> {
  const code = normalizeCode(rawCode);

  if (code === normalizeCode(MOCK_MEMBER.code)) {
    return {
      userId: CURRENT_USER_ID,
      displayName: MOCK_MEMBER.displayName,
      role: MOCK_MEMBER.role,
      host,
    };
  }

  if (code === normalizeCode(MOCK_COORDINATOR.code)) {
    return {
      userId: MOCK_COORDINATOR.userId,
      displayName: MOCK_COORDINATOR.displayName,
      role: MOCK_COORDINATOR.role,
      host,
    };
  }

  const grant = await enrollmentGrantRepository.redeem(code, host);

  if (!grant) {
    return null;
  }

  return {
    userId: grant.userId,
    displayName: grant.displayName,
    role: grant.role,
    host: grant.host,
  };
}

/**
 * Ids for people who register on this device, continuing the roll's four-digit
 * numbers. A server issues the real identifier; the app only needs it unique
 * and stable for the account's lifetime, and unique across launches, so a
 * second person to register cannot inherit the first person's calendar.
 */
export async function newMemberId(): Promise<string> {
  // A failed read is not a missing key: falling back to the seed floor here
  // would hand out a number that may already belong to the last account this
  // phone made. The caller stops registration instead.
  const raw = await AsyncStorage.getItem(MEMBER_COUNTER_KEY);
  const stored = raw ? Number(raw) : Number.NaN;
  const floor = firstFreeNumber();
  const next = Number.isFinite(stored) && stored >= floor ? stored : floor;

  await AsyncStorage.setItem(MEMBER_COUNTER_KEY, String(next + 1));

  return String(next).padStart(4, "0");
}
