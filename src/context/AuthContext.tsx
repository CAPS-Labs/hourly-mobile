import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  MOCK_ADDRESS_REQUEST_HOURS,
  MOCK_JOIN_TICKET,
  MOCK_MEMBER,
  MOCK_PENDING_EXPIRY_MINUTES,
  MOCK_POLLS_BEFORE_DECISION,
  MOCK_REMOVED_MEMBER,
} from "../data/mockAuth";
import { CURRENT_ORGANIZATION } from "../data/mockData";
import { normalizeCode, normalizeHostInput, parseCodePayload } from "../domain/codes";
import type { Organization, OrganizationRole } from "../types/models";

/**
 * The app's sign-in state, backed by stand-in data for now. The states are the
 * ones CLIENT_REQS.md asks for: no session, a pending session that reaches
 * nothing, and an active membership. The tab shell only renders for the last.
 */

export type AuthStatus = "signedOut" | "pending" | "active";

export type AuthSession = {
  displayName: string;
  email: string;
  /** The membership's role on the server. Registration never sets "admin". */
  role: OrganizationRole;
  host: string;
  organization: Organization;
  deviceLabel: string;
};

/** The organization half of a scanned join ticket. */
export type JoinTicket = {
  code: string;
  organization: Organization;
  host: string;
  places: number;
  expiresLabel: string;
};

export type PendingWait = {
  kind: "join" | "ticketSignIn" | "address";
  organization: Organization;
  host: string;
  displayName?: string;
  email?: string;
  role?: OrganizationRole;
  deviceLabel?: string;
  /** Shown large for a sign-in request, and matched on the administrator's roll. */
  digits?: string;
  /** Set for a sign-in that found a removed membership. */
  rejoinRemovedOn?: string;
  expiresAt: number;
};

export type CodeResolution =
  | { kind: "enroll"; host?: string; code: string }
  | { kind: "join"; ticket: JoinTicket; host?: string }
  | { kind: "signIn"; host?: string; code: string }
  | { kind: "invalid"; message: string };

/** What a poll of a pending request came back with. */
export type PollResult = "waiting" | "active" | "register" | "grant" | "closed";

export type RegistrationInput = {
  displayName: string;
  email: string;
  deviceLabel: string;
};

export type ContactInput = {
  email: string;
  deviceLabel: string;
};

export type SignInAttempt = { ok: true } | { ok: false; message: string };

export const EMAIL_IN_USE_MESSAGE =
  "That address is already registered here. Ask an administrator to add you.";

export const SIGN_IN_UNAVAILABLE_MESSAGE =
  "No membership here matches that address. Ask your coordinator, or scan the join code if you are new.";

type AuthState = {
  status: AuthStatus;
  host: string | null;
  session: AuthSession | null;
  pending: PendingWait | null;
  /** True right after an enrollment code redeemed, until the person continues. */
  justEnrolled: boolean;
  connect: (input: string) => string | null;
  resolveCode: (raw: string) => CodeResolution;
  enroll: (code: string, deviceLabel: string, atHost?: string) => void;
  beginRegistration: (input: RegistrationInput) => string | null;
  beginTicketSignIn: (input: ContactInput) => SignInAttempt;
  beginAddressRequest: (input: ContactInput) => void;
  pollPending: () => PollResult;
  completeApprovedRegistration: (input: RegistrationInput) => void;
  abandonPending: () => void;
  dismissEnrollmentConfirmation: () => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

function ticketAt(host: string): JoinTicket {
  return {
    code: MOCK_JOIN_TICKET.code,
    organization: MOCK_JOIN_TICKET.organization,
    host: host || "this server",
    places: MOCK_JOIN_TICKET.places,
    expiresLabel: MOCK_JOIN_TICKET.expiresLabel,
  };
}

function makeDigits() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Holds the server address, the pending request and the active session. The
 * mock server approves on the second foreground poll so the Waiting screen can
 * be walked through end to end.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [host, setHost] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [pending, setPending] = useState<PendingWait | null>(null);
  const [justEnrolled, setJustEnrolled] = useState(false);

  // Poll counting lives in refs: the poll decides synchronously and must not
  // depend on a render having happened in between.
  const pendingRef = useRef<PendingWait | null>(null);
  const pollsRef = useRef(0);

  const setPendingWait = useCallback((next: PendingWait | null) => {
    pendingRef.current = next;
    pollsRef.current = 0;
    setPending(next);
  }, []);

  const activate = useCallback((next: AuthSession) => {
    pendingRef.current = null;
    pollsRef.current = 0;
    setPending(null);
    setSession(next);
  }, []);

  const status: AuthStatus = session ? "active" : pending ? "pending" : "signedOut";

  const connect = useCallback((input: string) => {
    const result = normalizeHostInput(input);

    if ("error" in result) {
      return result.error;
    }

    setHost(result.host);
    return null;
  }, []);

  const resolveCode = useCallback(
    (raw: string): CodeResolution => {
      const payload = parseCodePayload(raw);
      const connectedHost = host ?? "";

      if (payload) {
        if (payload.kind === "join") {
          return { kind: "join", ticket: ticketAt(payload.host ?? connectedHost), host: payload.host };
        }

        if (payload.kind === "signIn") {
          return { kind: "signIn", host: payload.host, code: payload.code };
        }

        return { kind: "enroll", host: payload.host, code: payload.code };
      }

      const code = normalizeCode(raw);

      if (code.length !== 12) {
        return { kind: "invalid", message: "Enter the twelve characters from your code." };
      }

      if (code === normalizeCode(MOCK_JOIN_TICKET.code)) {
        return { kind: "join", ticket: ticketAt(connectedHost) };
      }

      return { kind: "enroll", code };
    },
    [host]
  );

  const enroll = useCallback(
    (_code: string, deviceLabel: string, atHost?: string) => {
      setJustEnrolled(true);
      activate({
        displayName: MOCK_MEMBER.displayName,
        email: MOCK_MEMBER.email,
        role: MOCK_MEMBER.role,
        host: atHost ?? host ?? "",
        organization: CURRENT_ORGANIZATION,
        deviceLabel,
      });
    },
    [activate, host]
  );

  const beginRegistration = useCallback(
    ({ displayName, email, deviceLabel }: RegistrationInput) => {
      if (email.trim().toLowerCase() === MOCK_MEMBER.email) {
        return EMAIL_IN_USE_MESSAGE;
      }

      setPendingWait({
        kind: "join",
        organization: CURRENT_ORGANIZATION,
        host: host ?? "",
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        // A join ticket only ever makes a regular member; an administrator has
        // to grant a role on the server afterwards.
        role: "member",
        deviceLabel,
        expiresAt: Date.now() + MOCK_ADDRESS_REQUEST_HOURS * 60 * 60 * 1000,
      });

      return null;
    },
    [host, setPendingWait]
  );

  const beginTicketSignIn = useCallback(
    ({ email, deviceLabel }: ContactInput): SignInAttempt => {
      const address = email.trim().toLowerCase();
      const base = {
        kind: "ticketSignIn" as const,
        organization: CURRENT_ORGANIZATION,
        host: host ?? "",
        email: address,
        deviceLabel,
        expiresAt: Date.now() + MOCK_PENDING_EXPIRY_MINUTES * 60 * 1000,
      };

      if (address === MOCK_MEMBER.email) {
        setPendingWait({
          ...base,
          role: MOCK_MEMBER.role,
          displayName: MOCK_MEMBER.displayName,
          digits: makeDigits(),
        });
        return { ok: true };
      }

      if (address === MOCK_REMOVED_MEMBER.email) {
        setPendingWait({
          ...base,
          role: MOCK_REMOVED_MEMBER.role,
          displayName: MOCK_REMOVED_MEMBER.displayName,
          digits: makeDigits(),
          rejoinRemovedOn: MOCK_REMOVED_MEMBER.removedOn,
        });
        return { ok: true };
      }

      // A sign-in ticket for an address that is not a member, and one that does
      // not exist, read the same (C9.15).
      return { ok: false, message: SIGN_IN_UNAVAILABLE_MESSAGE };
    },
    [host, setPendingWait]
  );

  const beginAddressRequest = useCallback(
    ({ email, deviceLabel }: ContactInput) => {
      // The answer is uniform for every address (C9.19), so nothing here
      // depends on whether the mock server recognizes it.
      setPendingWait({
        kind: "address",
        organization: CURRENT_ORGANIZATION,
        host: host ?? "",
        email: email.trim().toLowerCase(),
        role: "member",
        deviceLabel,
        expiresAt: Date.now() + MOCK_ADDRESS_REQUEST_HOURS * 60 * 60 * 1000,
      });
    },
    [host, setPendingWait]
  );

  const pollPending = useCallback((): PollResult => {
    const current = pendingRef.current;

    if (!current) {
      return "closed";
    }

    pollsRef.current += 1;

    if (pollsRef.current < MOCK_POLLS_BEFORE_DECISION) {
      return "waiting";
    }

    if (current.kind === "address") {
      const address = current.email ?? "";
      const known = address === MOCK_MEMBER.email || address === MOCK_REMOVED_MEMBER.email;

      // A known member is approved with a grant, not a session (C9.21).
      return known ? "grant" : "register";
    }

    activate({
      displayName: current.displayName ?? MOCK_MEMBER.displayName,
      email: current.email ?? MOCK_MEMBER.email,
      role: current.role ?? "member",
      host: current.host,
      organization: current.organization,
      deviceLabel: current.deviceLabel ?? "",
    });

    return "active";
  }, [activate]);

  const completeApprovedRegistration = useCallback(
    ({ displayName, email, deviceLabel }: RegistrationInput) => {
      activate({
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        role: "member",
        host: host ?? "",
        organization: CURRENT_ORGANIZATION,
        deviceLabel,
      });
    },
    [activate, host]
  );

  const abandonPending = useCallback(() => {
    pendingRef.current = null;
    pollsRef.current = 0;
    setPending(null);
  }, []);

  const dismissEnrollmentConfirmation = useCallback(() => {
    setJustEnrolled(false);
  }, []);

  const signOut = useCallback(() => {
    pendingRef.current = null;
    pollsRef.current = 0;
    setPending(null);
    setSession(null);
    setJustEnrolled(false);
  }, []);

  const value: AuthState = useMemo(
    () => ({
      status,
      host,
      session,
      pending,
      justEnrolled,
      connect,
      resolveCode,
      enroll,
      beginRegistration,
      beginTicketSignIn,
      beginAddressRequest,
      pollPending,
      completeApprovedRegistration,
      abandonPending,
      dismissEnrollmentConfirmation,
      signOut,
    }),
    [
      status,
      host,
      session,
      pending,
      justEnrolled,
      connect,
      resolveCode,
      enroll,
      beginRegistration,
      beginTicketSignIn,
      beginAddressRequest,
      pollPending,
      completeApprovedRegistration,
      abandonPending,
      dismissEnrollmentConfirmation,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Reads the sign-in state. Throws outside `AuthProvider` so a missing provider
 * fails loudly instead of silently rendering a signed-out app.
 */
export function useAuth() {
  const state = useContext(AuthContext);

  if (!state) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }

  return state;
}
