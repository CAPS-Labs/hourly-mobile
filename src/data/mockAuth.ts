import { CURRENT_ORGANIZATION, MEMBERS } from "./mockData";
import type { Organization } from "../types/models";

/**
 * Stand-in for the server's side of enrollment and sign-in, the way mockData
 * stands in for projects and hours. Everything here is session-local.
 */

export type MockJoinTicket = {
  code: string;
  organization: Organization;
  places: number;
  expiresLabel: string;
};

/**
 * The open join ticket an administrator would be holding up at the front of a
 * room. The code avoids I, L, O and U because the entry screen reads those as
 * digits or as V.
 */
export const MOCK_JOIN_TICKET: MockJoinTicket = {
  code: "GARDEN-TEAM-26",
  organization: CURRENT_ORGANIZATION,
  places: 20,
  expiresLabel: "closes in about an hour",
};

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
 * project coordinator gets — and the ones they must not get — can be walked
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

/**
 * Ids for people who register on this device, continuing the roll's four-digit
 * numbers. A server issues the real identifier; the app only needs it unique
 * and stable for the account's lifetime.
 */
let nextMemberNumber = MEMBERS.reduce((max, member) => Math.max(max, Number(member.id)), 0) + 1;

export function newMemberId() {
  return String(nextMemberNumber++).padStart(4, "0");
}
