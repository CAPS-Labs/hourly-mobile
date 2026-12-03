import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  MOCK_JOIN_REQUEST_HOURS,
  MOCK_JOIN_TICKET,
  MOCK_MEMBER,
  MOCK_POLLS_BEFORE_DECISION,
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
  organization: Organization;
  host: string;
  displayName: string;
  email: string;
  role: OrganizationRole;
  deviceLabel: string;
  expiresAt: number;
};

export type CodeResolution =
  | { kind: "enroll"; host?: string; code: string }
  | { kind: "join"; ticket: JoinTicket; host?: string }
  | { kind: "signIn"; host?: string; code: string }
  | { kind: "invalid"; message: string };

/** What a poll of a pending request came back with. */
export type PollResult = "waiting" | "active" | "closed";

export type RegistrationInput = {
  displayName: string;
  email: string;
  deviceLabel: string;
};

export const EMAIL_IN_USE_MESSAGE =
  "That address is already registered here. Ask an administrator to add you.";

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
  pollPending: () => PollResult;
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
        organization: CURRENT_ORGANIZATION,
        host: host ?? "",
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        // A join ticket only ever makes a regular member; an administrator has
        // to grant a role on the server afterwards.
        role: "member",
        deviceLabel,
        expiresAt: Date.now() + MOCK_JOIN_REQUEST_HOURS * 60 * 60 * 1000,
      });

      return null;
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

    activate({
      displayName: current.displayName,
      email: current.email,
      role: current.role,
      host: current.host,
      organization: current.organization,
      deviceLabel: current.deviceLabel,
    });

    return "active";
  }, [activate]);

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
      pollPending,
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
      pollPending,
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
