import { CURRENT_ORGANIZATION } from "./mockData";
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
  displayName: "Peter Schmidt",
  email: "peter@example.org",
  role: "admin" as const,
};

/** A member whose membership was removed, so a sign-in can offer a rejoin. */
export const MOCK_REMOVED_MEMBER = {
  displayName: "Cade Palmer",
  email: "cade@example.org",
  role: "member" as const,
  removedOn: "14 March 2026",
};

/**
 * How many foreground polls the stand-in server takes to decide a request.
 * Real approval is a person tapping on another device; two polls keeps the
 * waiting screen demonstrable without pretending it is instant.
 */
export const MOCK_POLLS_BEFORE_DECISION = 2;

/** How long a sign-in request stays open. */
export const MOCK_PENDING_EXPIRY_MINUTES = 10;

/** How long an address-only request stays open. */
export const MOCK_ADDRESS_REQUEST_HOURS = 24;
