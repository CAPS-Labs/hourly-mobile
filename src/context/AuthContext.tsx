import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  MOCK_COORDINATOR,
  MOCK_JOIN_REQUEST_HOURS,
  MOCK_MEMBER,
  MOCK_POLLS_BEFORE_DECISION,
  newMemberId,
} from "../data/mockAuth";
import { enrollmentGrantRepository } from "../data/enrollmentGrantRepository";
import type { EnrollmentGrant } from "../data/enrollmentGrantRepository";
import { registrationRequestRepository } from "../data/registrationRequestRepository";
import type { RegistrationRequest } from "../data/registrationRequestRepository";
import { roomCodeRepository } from "../data/roomCodeRepository";
import type { RoomCode } from "../data/roomCodeRepository";
import { CURRENT_ORGANIZATION, CURRENT_USER_ID, MEMBERS } from "../data/mockData";
import { sessionRepository } from "../data/sessionRepository";
import { normalizeCode, normalizeHostInput, parseCodePayload } from "../domain/codes";
import type { Organization, OrganizationRole } from "../types/models";

/**
 * The app's sign-in state, backed by stand-in data for now. The states are the
 * ones CLIENT_REQS.md asks for: no session, a pending session that reaches
 * nothing, and an active membership. The tab shell only renders for the last.
 */

export type AuthStatus = "signedOut" | "pending" | "active";

export type AuthSession = {
  /** The membership's id, assigned when the account was created. */
  userId: string;
  displayName: string;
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
  /** The stored request an administrator decides on. */
  requestId: string;
  organization: Organization;
  host: string;
  userId: string;
  displayName: string;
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
export type PollResult = "waiting" | "active" | "closed" | "denied";

export type RegistrationInput = {
  firstName: string;
  lastName: string;
  deviceLabel: string;
};

export const NAME_IN_USE_MESSAGE =
  "Someone with that name is already on this roll. Add a middle name, or ask your coordinator to check the roster.";

type AuthState = {
  status: AuthStatus;
  /** True until the phone's stored session has been read, so nothing flashes. */
  restoring: boolean;
  host: string | null;
  session: AuthSession | null;
  pending: PendingWait | null;
  /** True right after a code opens an account, until the person continues. */
  justActivated: boolean;
  /** A refusal an admin made, shown once on the entry screen. */
  notice: string | null;
  connect: (input: string) => string | null;
  resolveCode: (raw: string) => Promise<CodeResolution>;
  /** Redeems a code; resolves to the message to show when it is not good. */
  enroll: (code: string, deviceLabel: string, atHost?: string) => Promise<string | null>;
  /** A single-use code for one member, made by an administrator. */
  issueEnrollmentGrant: (member: {
    userId: string;
    displayName: string;
    role: OrganizationRole;
  }) => Promise<EnrollmentGrant>;
  beginRegistration: (input: RegistrationInput) => Promise<string | null>;
  /** The open room code on this server, if an administrator made one. */
  roomCode: RoomCode | null;
  /** A room code anyone can register with; null when no server is connected. */
  makeRoomCode: (minutes: number, places: number) => Promise<RoomCode | null>;
  closeRoomCode: () => Promise<void>;
  /** Accounts made with a room code that still wait on a decision. */
  waiting: RegistrationRequest[];
  refreshWaiting: () => Promise<void>;
  decideRegistration: (
    id: string,
    status: "approved" | "denied"
  ) => Promise<RegistrationRequest | null>;
  pollPending: () => Promise<PollResult>;
  abandonPending: () => void;
  dismissActivation: () => void;
  dismissNotice: () => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

function ticketFromRoom(room: RoomCode, host: string): JoinTicket {
  const minutes = Math.max(0, Math.round((room.expiresAt - Date.now()) / 60_000));
  const hours = Math.round(minutes / 60);
  const expiresLabel =
    minutes >= 60
      ? `closes in about ${hours} ${hours === 1 ? "hour" : "hours"}`
      : `closes in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;

  return {
    code: room.code,
    organization: CURRENT_ORGANIZATION,
    host: host || room.host,
    places: room.places,
    expiresLabel,
  };
}

/** Names that differ only in case or spacing belong to the same person. */
function nameKey(...parts: string[]) {
  return parts.join(" ").trim().toLowerCase().replace(/\s+/g, " ");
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
  const [justActivated, setJustActivated] = useState(false);
  const [roomCode, setRoomCode] = useState<RoomCode | null>(null);
  const [waiting, setWaiting] = useState<RegistrationRequest[]>([]);
  // A denial is the one answer the waiting screen cannot show: the gate has
  // already dropped the person on the entry screen by the time it arrives.
  const [notice, setNotice] = useState<string | null>(null);
  // Nothing is decided until the phone's stored session has been read: the
  // gate holds a blank screen rather than flashing the signed-out entry.
  const [restoring, setRestoring] = useState(true);
  // A rejected read is not an empty store, so writes wait for one that worked:
  // saving the initial blank state would destroy the record being recovered.
  const [restored, setRestored] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);

  // Poll counting lives in refs: the poll decides synchronously and must not
  // depend on a render having happened in between.
  const pendingRef = useRef<PendingWait | null>(null);
  const pollsRef = useRef(0);
  // Names already on the organization's roll, so two people cannot register as
  // the same person.
  const takenNames = useRef(new Set(MEMBERS.map((member) => nameKey(member.name))));

  // A session outlives the app process until the person signs out, which is
  // exactly what signing out ends: the stored record is dropped, so the next
  // launch asks for a code instead of resuming. The server address stays,
  // because that is where the next code is sent.
  useEffect(() => {
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | null = null;

    sessionRepository
      .load()
      .then((stored) => {
        if (stopped) {
          return;
        }

        if (stored) {
          setHost(stored.host);
          setSession(stored.session);

          // A registration waiting on an administrator resumes where it was,
          // so closing the app does not mean registering again.
          if (stored.pending && stored.pending.expiresAt > Date.now()) {
            pendingRef.current = stored.pending;
            pollsRef.current = 0;
            setPending(stored.pending);
          }
        }

        setRestored(true);
        setRestoring(false);
      })
      .catch(() => {
        if (stopped) {
          return;
        }

        // A second read often succeeds on its own, and the gate keeps the
        // blank screen while it tries. After that the entry screen shows, and
        // writes stay off until a read works.
        if (restoreAttempt < 2) {
          retry = setTimeout(() => {
            if (!stopped) {
              setRestoreAttempt((attempt) => attempt + 1);
            }
          }, 800);
          return;
        }

        setRestoring(false);
      });

    return () => {
      stopped = true;

      if (retry) {
        clearTimeout(retry);
      }
    };
  }, [restoreAttempt]);

  // Every change to who is signed in, or to the server the phone is pointed
  // at, is written straight back. The repository chains its writes, so ending
  // a session cannot be overtaken by the sign-in that follows it.
  useEffect(() => {
    if (!restored) {
      return;
    }

    void sessionRepository.save({ host, session, pending }).catch(() => undefined);
  }, [host, pending, restored, session]);

  // The door belongs to the server the phone is connected to: read its open
  // room and the people waiting on it whenever that address changes.
  useEffect(() => {
    let stopped = false;

    if (!host) {
      setRoomCode(null);
      setWaiting([]);
      return () => {
        stopped = true;
      };
    }

    void roomCodeRepository
      .read(host)
      .then((open) => {
        if (!stopped) {
          setRoomCode(open);
        }
      })
      .catch(() => undefined);

    void registrationRequestRepository
      .listWaiting(host)
      .then((requests) => {
        if (!stopped) {
          setWaiting(requests);
        }
      })
      .catch(() => undefined);

    return () => {
      stopped = true;
    };
  }, [host]);

  const refreshWaiting = useCallback(async () => {
    if (!host) {
      setWaiting([]);
      return;
    }

    const requests = await registrationRequestRepository.listWaiting(host).catch(() => null);

    if (requests) {
      setWaiting(requests);
    }
  }, [host]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  const setPendingWait = useCallback((next: PendingWait | null) => {
    pendingRef.current = next;
    pollsRef.current = 0;
    setPending(next);
  }, []);

  const activate = useCallback((next: AuthSession) => {
    // A sign-in the person just made is this phone's record now, so it is
    // written even if the stored record could not be read at launch.
    setRestored(true);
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
    async (raw: string): Promise<CodeResolution> => {
      const payload = parseCodePayload(raw);
      const connectedHost = host ?? "";

      if (payload) {
        if (payload.kind === "join") {
          // A join payload only opens registration while its room is open:
          // otherwise a made-up QR starts a flow the typed path would refuse.
          const room = await roomCodeRepository
            .find(payload.code, payload.host ?? connectedHost)
            .catch(() => null);

          if (!room) {
            return {
              kind: "invalid",
              message: "That room code has closed. Ask your administrator for a new one.",
            };
          }

          return {
            kind: "join",
            ticket: ticketFromRoom(room, payload.host ?? connectedHost),
            host: payload.host,
          };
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

      // A room code never signs an account in: it only starts a registration.
      const room = await roomCodeRepository.find(code, connectedHost).catch(() => null);

      if (room) {
        return { kind: "join", ticket: ticketFromRoom(room, connectedHost) };
      }

      return { kind: "enroll", code };
    },
    [host]
  );

  /**
   * Redeeming a code adds this phone to the account it names: the same door for
   * a first phone and for an additional one (reference design §16.47 rule 8).
   * Only an issued code works — a member's single-use one, or a seeded phone's.
   * A spent or expired code is refused, so signing out means asking an
   * administrator for a new one.
   */
  const enroll = useCallback(
    async (code: string, deviceLabel: string, atHost?: string): Promise<string | null> => {
      const targetHost = atHost ?? host ?? "";
      const normalized = normalizeCode(code);

      // The administrator's and coordinator's own phones, enrolled before this
      // build, so development can reach both sets of views. Nothing here lets a
      // person pick a role: the account's stored one comes back with the code.
      const seeded: { userId: string; displayName: string; role: OrganizationRole } | null =
        normalized === normalizeCode(MOCK_MEMBER.code)
          ? {
              userId: CURRENT_USER_ID,
              displayName: MOCK_MEMBER.displayName,
              role: MOCK_MEMBER.role,
            }
          : normalized === normalizeCode(MOCK_COORDINATOR.code)
            ? {
                userId: MOCK_COORDINATOR.userId,
                displayName: MOCK_COORDINATOR.displayName,
                role: MOCK_COORDINATOR.role,
              }
            : null;

      const account =
        seeded ?? (await enrollmentGrantRepository.redeem(normalized, targetHost));

      if (!account) {
        return "That code has already been used or has expired. Ask an administrator for a new one.";
      }

      setJustActivated(true);
      activate({
        userId: account.userId,
        displayName: account.displayName,
        role: account.role,
        host: targetHost,
        organization: CURRENT_ORGANIZATION,
        deviceLabel,
      });

      return null;
    },
    [activate, host]
  );

  const issueEnrollmentGrant = useCallback(
    (member: { userId: string; displayName: string; role: OrganizationRole }) =>
      enrollmentGrantRepository.issue({
        ...member,
        host: session?.host ?? host ?? "",
      }),
    [host, session]
  );

  const makeRoomCode = useCallback(
    async (minutes: number, places: number): Promise<RoomCode | null> => {
      if (!host) {
        return null;
      }

      const issued = await roomCodeRepository.issue({ host, minutes, places });
      setRoomCode(issued);
      return issued;
    },
    [host]
  );

  const closeRoomCode = useCallback(async () => {
    if (!host) {
      return;
    }

    await roomCodeRepository.close(host);
    setRoomCode(null);
  }, [host]);

  const decideRegistration = useCallback(
    async (id: string, status: "approved" | "denied"): Promise<RegistrationRequest | null> => {
      const decided = await registrationRequestRepository.decide(id, status);

      await refreshWaiting();

      return decided;
    },
    [refreshWaiting]
  );

  const beginRegistration = useCallback(
    async ({ firstName, lastName, deviceLabel }: RegistrationInput) => {
      const displayName = `${firstName.trim()} ${lastName.trim()}`;

      if (takenNames.current.has(nameKey(displayName))) {
        return NAME_IN_USE_MESSAGE;
      }

      // Registering is a fresh record too: it is kept even when the launch read
      // failed, so approval can still arrive after a relaunch.
      setRestored(true);

      // The server would mint the id; here the app does, so every account has
      // one from the moment it exists.
      const userId = await newMemberId();
      const expiresAt = Date.now() + MOCK_JOIN_REQUEST_HOURS * 60 * 60 * 1000;
      // The request is written where the admit screen reads it, so an
      // administrator can approve this account while it waits.
      const request = await registrationRequestRepository.create({
        host: host ?? "",
        userId,
        displayName,
        deviceLabel,
        expiresAt,
      });

      setPendingWait({
        requestId: request.id,
        organization: CURRENT_ORGANIZATION,
        host: host ?? "",
        userId,
        displayName,
        // A room code only ever makes a regular member; an administrator has
        // to grant a role afterwards.
        role: "member",
        deviceLabel,
        expiresAt,
      });

      return null;
    },
    [host, setPendingWait]
  );

  const pollPending = useCallback(async (): Promise<PollResult> => {
    const current = pendingRef.current;

    if (!current) {
      return "closed";
    }

    // The request has a lifetime even while the phone was asleep: a relaunch
    // after it has run out closes it instead of approving it.
    if (Date.now() >= current.expiresAt) {
      pendingRef.current = null;
      pollsRef.current = 0;
      setPending(null);
      return "closed";
    }

    const read = await registrationRequestRepository
      .get(current.requestId)
      .then((stored) => ({ ok: true as const, request: stored }))
      .catch(() => ({ ok: false as const, request: null }));

    // A read that failed says nothing about the request, so the phone keeps
    // waiting instead of taking the silence as a reason to let them in.
    if (!read.ok || !read.request) {
      return "waiting";
    }

    const request = read.request;

    if (request.status === "denied") {
      pendingRef.current = null;
      pollsRef.current = 0;
      setPending(null);
      setNotice("Ask an admin for help, then try again with a new code.");
      return "denied";
    }

    pollsRef.current += 1;

    // An administrator's decision wins. Until one is made, the stand-in server
    // approves on its own so a solo demo can reach the app.
    let approved = request.status === "approved";

    if (!approved && pollsRef.current >= MOCK_POLLS_BEFORE_DECISION) {
      // The stand-in approval is awaited: the account opens only when the
      // stored request really is approved afterwards.
      const decided = await registrationRequestRepository
        .decide(current.requestId, "approved")
        .catch(() => null);

      approved = decided?.status === "approved";
    }

    if (!approved) {
      return "waiting";
    }

    // The phone may have moved on while the request was being read.
    if (pendingRef.current?.requestId !== current.requestId) {
      return "closed";
    }

    // The name is spoken for only once the account exists, so a request that is
    // abandoned does not hold it against the next person.
    takenNames.current.add(nameKey(current.displayName));
    activate({
      userId: current.userId,
      displayName: current.displayName,
      role: current.role,
      host: current.host,
      organization: current.organization,
      deviceLabel: current.deviceLabel,
    });
    // A registration lands in the app the same way an enrollment code does: the
    // first screen names the account the phone became (C2.2).
    setJustActivated(true);

    return "active";
  }, [activate]);

  const abandonPending = useCallback(() => {
    pendingRef.current = null;
    pollsRef.current = 0;
    setPending(null);
  }, []);

  const dismissActivation = useCallback(() => {
    setJustActivated(false);
  }, []);

  const signOut = useCallback(() => {
    pendingRef.current = null;
    pollsRef.current = 0;
    setPending(null);
    setSession(null);
    setJustActivated(false);
  }, []);

  const value: AuthState = useMemo(
    () => ({
      status,
      restoring,
      host,
      session,
      pending,
      justActivated,
      notice,
      connect,
      resolveCode,
      enroll,
      issueEnrollmentGrant,
      beginRegistration,
      roomCode,
      makeRoomCode,
      closeRoomCode,
      waiting,
      refreshWaiting,
      decideRegistration,
      pollPending,
      abandonPending,
      dismissActivation,
      dismissNotice,
      signOut,
    }),
    [
      status,
      restoring,
      host,
      session,
      pending,
      justActivated,
      notice,
      connect,
      resolveCode,
      enroll,
      issueEnrollmentGrant,
      beginRegistration,
      roomCode,
      makeRoomCode,
      closeRoomCode,
      waiting,
      refreshWaiting,
      decideRegistration,
      pollPending,
      abandonPending,
      dismissActivation,
      dismissNotice,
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
