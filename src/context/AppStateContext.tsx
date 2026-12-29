import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState as DeviceAppState } from "react-native";

import {
  PROJECTS,
  PROJECT_MEMBERSHIPS,
  CURRENT_ORGANIZATION,
  CURRENT_USER_ID,
  MEMBERS,
  OPPORTUNITIES,
} from "../data/mockData";
import { hourRepository, NewHourEntry } from "../data/hourRepository";
import { rosterRepository } from "../data/rosterRepository";
import { signUpRepository } from "../data/signUpRepository";
import { enrollmentGrantRepository } from "../data/enrollmentGrantRepository";
import {
  DEFAULT_REMINDER_SETTINGS,
  reminderSettingsRepository,
} from "../data/reminderSettingsRepository";
import {
  isValidYearlyGoal,
  organizationGoalRepository,
} from "../data/organizationGoalRepository";
import { MOCK_MEMBER } from "../data/mockAuth";
import { canManageProject, isAdmin } from "../domain/access";
import { DEFAULT_YEARLY_GOAL_HOURS } from "../domain/goal";
import { eventWhenLabel } from "../domain/dates";
import {
  calendarToStore,
  keptRecords,
  mergeCalendar,
  splitCalendarByAudience,
} from "../domain/events";
import { useAuth } from "./AuthContext";
import {
  bumpMembershipRevision,
  isMembershipRevisionCurrent,
} from "./membershipRevisions";
import type { MembershipRevisions } from "./membershipRevisions";
import {
  AccessStatus,
  Project,
  ProjectAccess,
  ProjectMembership,
  HourEntry,
  Member,
  Organization,
  OrganizationRole,
  Opportunity,
  ShiftNotice,
  ReminderSettings,
} from "../types/models";

type ProjectInput = {
  name: string;
  description: string;
  access: ProjectAccess;
};

type OpportunityInput = {
  /** Null posts an organization-wide event instead of a project shift. */
  projectId: number | null;
  title: string;
  startsAt: string;
  endsAt: string;
  where: string;
  spots: number;
};

/** A roster row: the member, their hours, and when they last logged any. */
export type RosterEntry = Member & {
  hours: number;
  lastLoggedAt: string | null;
};

type AppState = {
  organization: Organization;
  /** Every member's hours together. */
  organizationTotalHours: number;
  /** Hours logged in the last seven days, by anyone. */
  hoursThisWeek: number;
  volunteerCount: number;
  personalHours: number;
  /** The signed-in member's id. It names them in the data, never in the UI. */
  viewerId: string;
  viewerRole: OrganizationRole;
  members: Member[];
  /** Everyone with their hours, alphabetical by last name. */
  roster: RosterEntry[];
  projects: Project[];
  /** Everything on the calendar, soonest first is the caller's job. */
  opportunities: Opportunity[];
  /**
   * True when the phone's calendar could not be read. Nothing is saved while it
   * is, so the shell says so instead of accepting edits that would vanish.
   */
  calendarFailed: boolean;
  /**
   * True once the active account's calendar has been read. Until then nothing
   * can be edited, because the change would be lost with the load that follows.
   */
  calendarReady: boolean;
  /** Reads the calendar again, after a failed read. */
  retryCalendar: () => void;
  /**
   * The viewer's own calendar: the organization-wide events plus the shifts
   * they signed up for. An admin sees the whole organization instead, so this
   * is only for the member home.
   */
  myCalendarEvents: Opportunity[];
  opportunitiesInProject: (projectId: number) => Opportunity[];
  /** Admin or coordinator action: add an opportunity to a project. */
  createOpportunity: (input: OpportunityInput) => void;
  /** Change an event that is already on the calendar. */
  updateOpportunity: (opportunityId: number, input: OpportunityInput) => void;
  /** Take an event off the calendar; sign-ups for it go with it. */
  cancelOpportunity: (opportunityId: number) => void;
  isSignedUp: (opportunityId: number) => boolean;
  toggleOpportunitySignUp: (opportunityId: number) => void;
  /** Changes to shifts the viewer is signed up for, newest first. */
  shiftNotices: ShiftNotice[];
  /** Clears the notices that were on screen once they have been read. */
  dismissShiftNotices: (noticeIds: string[]) => void;
  /** The current member's memberships, for the access rules in domain/access. */
  projectMemberships: ProjectMembership[];
  /** One person's memberships, for the roster's coordinator controls. */
  membershipsOf: (userId: string) => ProjectMembership[];
  requestProjectAccess: (projectId: number) => void;
  /** A member withdrawing their own request before it is decided. */
  cancelProjectAccessRequest: (projectId: number) => void;
  /** Project requests still waiting on a decision, across every project. */
  pendingRequestCount: number;

  // Admin surface. The screens gate these behind the role; they are dumb writers.
  createProject: (input: ProjectInput) => void;
  updateProject: (projectId: number, input: Partial<ProjectInput>) => void;
  /** Everyone's membership in one project, not just the viewer's. */
  membershipsFor: (projectId: number) => ProjectMembership[];
  /** Approve, deny, add or remove a member. `null` removes the membership. */
  setProjectMembership: (
    projectId: number,
    userId: string,
    status: AccessStatus | null
  ) => number;
  /**
   * Undo a membership decision, but only while its revision is still current.
   * Returns false when a newer change replaced it.
   */
  undoProjectDecision: (
    projectId: number,
    userId: string,
    revision: number
  ) => boolean;
  /** Give or take away the running of one project. */
  setCoordinator: (projectId: number, userId: string, coordinator: boolean) => void;
  setMemberRole: (userId: string, role: OrganizationRole) => void;
  /**
   * Adds an approved registration to the roster: the roster is saved first and
   * the member appears only after the save works. Resolves to an error message
   * when the roster could not be saved, and null on success.
   */
  addMember: (member: { id: string; name: string; role: OrganizationRole }) => Promise<
    string | null
  >;
  /**
   * Remove someone and everything they were part of. Resolves to an error
   * message when their hours could not be removed, and changes nothing then.
   */
  removeMember: (userId: string) => Promise<string | null>;

  submissions: HourEntry[];
  /** The viewer's hours per project, biggest first. */
  hoursByProject: { project: Project; hours: number }[];
  /** Everyone's hours per project, biggest first. */
  organizationHoursByProject: { project: Project; hours: number }[];
  /** The newest entries across the organization. */
  recentHours: HourEntry[];
  hoursFor: (userId: string) => HourEntry[];
  /** Resolves to an error message when the hour store refused the entry. */
  submitHours: (input: NewHourEntry) => Promise<string | null>;

  /** The organization's yearly hours goal, editable by an admin in Roster. */
  yearlyGoalHours: number;
  /** False while the saved goal is still being read. */
  yearlyGoalReady: boolean;
  /** Saves the yearly goal; resolves to an error message or null. */
  setYearlyGoal: (hours: number) => Promise<string | null>;

  /** The viewer's local hour-log reminder setting. */
  reminderSettings: ReminderSettings;
  /** False while the viewer's saved reminder setting is still being read. */
  reminderSettingsReady: boolean;
  /** Saves the viewer's reminder setting; resolves to an error message or null. */
  updateReminderSettings: (next: ReminderSettings) => Promise<string | null>;
};

const AppStateContext = createContext<AppState | null>(null);

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The seeded roster, by id: kept apart from whoever joins later. */
const SEEDED_MEMBER_IDS = new Set(MEMBERS.map((member) => member.id));

/** The two seeded Coffee Bar shifts every account starts out signed up for. */
const SEEDED_VIEWER_SIGN_UPS = [6, 9];

/**
 * A new account's first calendar: one shift ahead and one already served. The
 * spots are shared, so a shift somebody else already filled is left alone.
 */
function withSeededViewer(events: Opportunity[], viewerId: string): Opportunity[] {
  return events.map((event) => {
    const wanted =
      SEEDED_VIEWER_SIGN_UPS.includes(event.id) && !event.signedUpIds.includes(viewerId);
    const hasRoom = event.spots === 0 || event.signedUpIds.length < event.spots;

    return wanted && hasRoom
      ? { ...event, signedUpIds: [viewerId, ...event.signedUpIds] }
      : event;
  });
}

/** The shared attendance record wins over any account's copy of the same list. */
function withAttendance(
  events: Opportunity[],
  attendance: Record<string, string[]>
): Opportunity[] {
  return events.map((event) => {
    const ids = attendance[String(event.id)];
    return ids ? { ...event, signedUpIds: ids } : event;
  });
}

/**
 * The saved copy of a project wins over the seeded one, so a renamed or
 * restricted seeded project stays that way after a relaunch.
 */
function withStoredProjects(current: Project[], stored: Project[]): Project[] {
  const saved = new Map(stored.map((project) => [project.id, project]));
  const merged = current.map((project) => saved.get(project.id) ?? project);
  const known = new Set(merged.map((project) => project.id));

  return [...merged, ...stored.filter((project) => !known.has(project.id))];
}

function sumHours(rows: HourEntry[]) {
  return rows.reduce((sum, entry) => sum + entry.hours, 0);
}

/** A person's surname — the last word of the name they registered with. */
function surname(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : "";
}

/** Roster order: surname first, then the whole name so two Smiths stay ordered. */
function compareByLastName(a: Member, b: Member) {
  return (
    surname(a.name).localeCompare(surname(b.name), undefined, { sensitivity: "base" }) ||
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

/**
 * Holds the organization's state: the roster with their roles, projects,
 * sign-ups and everyone's hours. The calendar, the sign-ups and the notices
 * about them are what survives a relaunch; the rest is seeded session data.
 */
export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();

  // The viewer the tabs act as is whoever the auth gate signed in, and the
  // membership id travels with the session.
  const viewerId = session?.userId ?? CURRENT_USER_ID;
  const viewerName = session?.displayName ?? MOCK_MEMBER.displayName;
  // The account whose calendar is on screen. While the stored session is still
  // being read, or after signing out, there is none — and nothing is read or
  // written, so one account's calendar can never be saved over another's.
  const viewerKey = session?.userId ?? null;

  const [rosterMembers, setRosterMembers] = useState<Member[]>(MEMBERS);
  const [rosterHydrated, setRosterHydrated] = useState(false);
  const [projects, setProjects] = useState<Project[]>(PROJECTS);
  const [opportunities, setOpportunities] = useState<Opportunity[]>(OPPORTUNITIES);
  const [notices, setNotices] = useState<ShiftNotice[]>([]);
  // Whose calendar is in `opportunities`. Nothing is written until this names
  // the account on screen, so a store is never opened for the wrong person and
  // the seeded lists never overwrite what was saved.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  // A read that rejected is not an empty calendar: the screens say so, offer
  // `retryCalendar`, and nothing is written back until a read succeeds.
  const [calendarFailed, setCalendarFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [entries, setEntries] = useState<HourEntry[]>([]);
  const [yearlyGoalHours, setYearlyGoalValue] = useState(DEFAULT_YEARLY_GOAL_HOURS);
  const [yearlyGoalReady, setYearlyGoalReady] = useState(false);
  const [reminderSettings, setReminderSettingsValue] =
    useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [reminderSettingsReady, setReminderSettingsReady] = useState(false);
  const [allProjectMemberships, setAllProjectMemberships] =
    useState<ProjectMembership[]>(PROJECT_MEMBERSHIPS);
  // Latest project access for Undo callbacks, which run after a later render.
  const projectsRef = useRef<Project[]>(projects);
  projectsRef.current = projects;
  // One number per membership; any later change makes an old Undo stale.
  const membershipRevisionsRef = useRef<MembershipRevisions>({});
  const bumpRevision = useCallback((projectId: number, userId: string) => {
    return bumpMembershipRevision(
      membershipRevisionsRef.current,
      projectId,
      userId
    );
  }, []);

  // Management powers follow the roster, so a grant made there takes effect
  // immediately.
  const viewerRole: OrganizationRole = useMemo(() => {
    const stored = rosterMembers.find((member) => member.id === viewerId);
    return stored ? stored.role : session?.role ?? "member";
  }, [rosterMembers, session?.role, viewerId]);

  // Member lists carry the viewer by their own name instead of the seeded copy.
  const members = useMemo(
    () => [
      { id: viewerId, name: viewerName, role: viewerRole },
      ...rosterMembers.filter((member) => member.id !== viewerId),
    ],
    [rosterMembers, viewerId, viewerName, viewerRole]
  );

  // The store holds every member's hours, so it is read back whenever the
  // account changes rather than trusted from the previous one.
  useEffect(() => {
    let cancelled = false;

    hourRepository
      .listAll()
      .catch(() => [])
      .then((all) => {
        if (!cancelled) {
          setEntries(all);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [viewerId]);

  // Registering is the moment someone joins the organization in this mock, so
  // the roster keeps that person: otherwise a new volunteer is invisible to the
  // admin until somebody hands them a role, and could never be managed.
  useEffect(() => {
    if (!session?.userId) {
      return;
    }

    setRosterMembers((current) =>
      current.some((member) => member.id === session.userId)
        ? current
        : [
            ...current,
            { id: session.userId, name: session.displayName, role: session.role ?? "member" },
          ]
    );
  }, [session?.userId, session?.displayName, session?.role]);

  // The yearly goal is shared by everyone, so it is read once and saved by the
  // admin from Roster. A failed read keeps the default goal in view.
  useEffect(() => {
    let cancelled = false;

    organizationGoalRepository
      .load()
      .catch(() => DEFAULT_YEARLY_GOAL_HOURS)
      .then((hours) => {
        if (!cancelled) {
          setYearlyGoalValue(hours);
          setYearlyGoalReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Each account keeps its own reminder choice, so it is read again whenever
  // the signed-in account changes and nothing is scheduled before it loads.
  useEffect(() => {
    let cancelled = false;

    setReminderSettingsValue(DEFAULT_REMINDER_SETTINGS);
    setReminderSettingsReady(false);

    if (!viewerKey) {
      return () => {
        cancelled = true;
      };
    }

    reminderSettingsRepository
      .load(viewerKey)
      .catch(() => DEFAULT_REMINDER_SETTINGS)
      .then((settings) => {
        if (!cancelled) {
          setReminderSettingsValue(settings);
          setReminderSettingsReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [viewerKey]);

  const setYearlyGoal = useCallback(async (hours: number): Promise<string | null> => {
    if (!isValidYearlyGoal(hours)) {
      return "Enter a goal between 1 and 500 hours.";
    }

    try {
      await organizationGoalRepository.save(hours);
    } catch {
      return "The year goal could not be saved. Try again.";
    }

    setYearlyGoalValue(hours);
    return null;
  }, []);

  const updateReminderSettings = useCallback(
    async (next: ReminderSettings): Promise<string | null> => {
      if (!viewerKey) {
        return "Sign in again to change reminders.";
      }

      try {
        await reminderSettingsRepository.save(viewerKey, next);
      } catch {
        return "Reminder settings could not be saved. Try again.";
      }

      setReminderSettingsValue(next);
      return null;
    },
    [viewerKey]
  );

  // The roster outlives the app process too: role changes and the people an
  // admin approved have to be there after a relaunch. A failed read leaves the
  // seeded roster unwritten, so it cannot erase what is on the phone.

    // Nothing the admin changes is saved until the roster is read, so a read
    // that failed once is worth two more tries before the app gives up on it.
    async function readRoster(attempt: number = 0): Promise<Member[] | null> {
      try {
        return await rosterRepository.load();
      } catch (error: unknown) {
        if (attempt >= 2) {
          throw error;
        }

        await new Promise<null>((resolve) => setTimeout(resolve, 500));
        return readRoster(attempt + 1);
      }
    }

    // A saved roster is the whole roster, deletions included. Only someone who
    // joined on this phone while the read was running is kept.
    function mergeStoredRoster(stored: Member[], current: Member[]): Member[] {
      const saved = new Set(stored.map((member) => member.id));
      const joined = current.filter(
        (member) => !saved.has(member.id) && !SEEDED_MEMBER_IDS.has(member.id)
      );
    
      return [...stored, ...joined];
    }


  useEffect(() => {
    let stopped = false;

    readRoster()
      .then((stored) => {
        if (stopped) {
          return;
        }

        if (stored) {
          setRosterMembers((current) => mergeStoredRoster(stored, current));
        }
        setRosterHydrated(true);
      })
      .catch(() => undefined);

    return () => {
      stopped = true;
    };
  }, []);

  // Shifts, who is on them and the projects made here all have to outlive the
  // app process, and each is kept with the people it belongs to: a project's
  // shifts with the project, organization-wide ones with the organization.
  // Only the account's notices are its own.
  const retryCalendar = useCallback(() => setLoadAttempt((attempt) => attempt + 1), []);

    // The list on screen, for a callback whose state may be one render old.
  const rosterRef = useRef<Member[]>(MEMBERS);

  useEffect(() => {
    rosterRef.current = rosterMembers;
  }, [rosterMembers]);

  /**
   * The roster again, for a save that found no good read. Resolves to the
   * merged list, or null when every read failed. The flag follows the result,
   * so the screens stop reporting a failure after a good read.
   */
  const retryRoster = useCallback(async (): Promise<Member[] | null> => {
    const stored = await readRoster().catch(() => null);

    if (stored) {
      const merged = mergeStoredRoster(stored, rosterRef.current);

      setRosterMembers(merged);
      setRosterHydrated(true);

      return merged;
    }

    setRosterHydrated(false);
    return null;
  }, []);

  useEffect(() => {
    let stopped = false;

    // Every account starts from the seeded calendar, so one account's sign-ups
    // can never stand in for another's while its own store is being read.
    setLoadedFor(null);
    setOpportunities(OPPORTUNITIES);
    setNotices([]);

    if (!viewerKey) {
      // Signed out, or the stored session has not been read yet: there is no
      // account store to open.
      return () => {
        stopped = true;
      };
    }

    Promise.all([
      signUpRepository.load(viewerKey),
      signUpRepository.loadAttendance(),
      signUpRepository.loadOrgShifts(),
    ])
      .then(async ([stored, attendance, orgShifts]) => {
        if (stopped) {
          return;
        }

        // Read after `load`, which is what copies an older version's projects
        // into the shared store: asked in the same batch, this can come back
        // empty, and the save effect then writes that emptiness back.
        const savedProjects = await signUpRepository.loadProjects();

        if (stopped) {
          return;
        }

        // Every project on this phone is read, the seeded ones included: a
        // shift belongs to its project, not to whoever posted it.
        const projectIds = Array.from(
          new Set([...PROJECTS, ...savedProjects].map((project) => project.id))
        );
        const projectShifts = await Promise.all(
          projectIds.map((projectId) => signUpRepository.loadProjectShifts(projectId))
        );

        if (stopped) {
          return;
        }

        // Without a store this is the account's first launch, so it gets the
        // seeded shifts; the rest of the calendar is what the slices hold.
        const calendar = mergeCalendar(
          OPPORTUNITIES,
          [
            // Whatever an older version left in this account's snapshot comes
            // first, so a slice written since is the copy that wins.
            ...(stored?.events ?? []),
            ...orgShifts.events,
            ...projectShifts.flatMap((slice) => slice.events),
          ],
          [
            ...(stored?.cancelledIds ?? []),
            ...orgShifts.cancelledIds,
            ...projectShifts.flatMap((slice) => slice.cancelledIds),
          ]
        );
        // Who is on a shift is shared by the accounts on this phone; a member
        // who took the last spot cannot have it taken again by the next one. A
        // brand-new account still gets the demo sign-ups, now counted on the
        // shared list like any other.
        const shared = withAttendance(calendar, attendance);
        setOpportunities(stored ? shared : withSeededViewer(shared, viewerKey));

        // Projects made on this phone are shared too, so a saved shift opens
        // under its real name whichever account is signed in.
        if (savedProjects.length > 0) {
          setProjects((current) => withStoredProjects(current, savedProjects));
        }

        setNotices(stored?.notices ?? []);
        setCalendarFailed(false);
        setLoadedFor(viewerKey);
      })
      .catch(() => {
        // A failed or unreadable read is an unknown state, not an empty
        // calendar: `loadedFor` stays null, so nothing is written back over what
        // may still be on the phone, and the shell offers a retry.
        if (!stopped) {
          setCalendarFailed(true);
        }
      });

    return () => {
      stopped = true;
    };
  }, [loadAttempt, viewerKey]);

  // Every change to who is in what is written straight back, notices included.
  useEffect(() => {
    if (!viewerKey || loadedFor !== viewerKey) {
      return;
    }

    // A shift whose archive page is past its keep-by date is not written back:
    // its record and the sign-ups hanging off it are what the cleanup frees.
    // Logged hours live in their own store, so the admin's totals hold.
    const live = keptRecords(opportunities);
    const attendance = Object.fromEntries(
      live.map((event) => [String(event.id), event.signedUpIds])
    );

    // Each shift goes to the slice its audience reads. Only a manager writes a
    // slice: everybody else holds a copy, and writing that copy back could
    // erase a shift somebody else added in the meantime.
    const { organization, projects: projectSlices } = splitCalendarByAudience(
      OPPORTUNITIES,
      calendarToStore(OPPORTUNITIES, opportunities)
    );

    if (isAdmin(viewerRole)) {
      void signUpRepository.saveOrgShifts(organization).catch(() => undefined);
    }

    // The viewer's own memberships decide which slices they author: the memo
    // for them is declared further down, after this effect is registered.
    const myMemberships = allProjectMemberships.filter((entry) => entry.userId === viewerId);

    // Every project on the phone, not only the ones holding a shift: a project
    // whose last shift was deleted has to write an empty slice, or the stored
    // one brings that shift back on the next launch.
    const projectIds = Array.from(new Set([...PROJECTS, ...projects].map((project) => project.id)));

    projectIds.forEach((projectId) => {
      if (!canManageProject(projectId, myMemberships, viewerRole)) {
        return;
      }

      void signUpRepository
        .saveProjectShifts(projectId, projectSlices.get(projectId) ?? { events: [], cancelledIds: [] })
        .catch(() => undefined);
    });

    void signUpRepository
      .save(viewerKey, {
        // Enough to explain the last few changes, not an archive.
        notices: notices.slice(0, 50),
      })
      .catch(() => undefined);

    // Attendance and projects are shared, so every account on the phone sees
    // the same spots and can open the same saved shifts. Every project is
    // written, the seeded ones included, so an edit to one survives a relaunch.
    void signUpRepository.saveAttendance(attendance).catch(() => undefined);
    void signUpRepository.saveProjects(projects).catch(() => undefined);
  }, [
    allProjectMemberships,
    loadedFor,
    notices,
    opportunities,
    projects,
    viewerId,
    viewerKey,
    viewerRole,
  ]);

  // A change to a shift is only worth recording for the people on it; whoever
  // made the change does not need telling about their own edit.
  const writeNotices = useCallback(
    (event: Opportunity, message: string, audience: string[] = event.signedUpIds) => {
      const recipients = audience.filter((id) => id !== viewerId);

      if (recipients.length === 0) {
        return;
      }

      const createdAt = new Date().toISOString();
      const stamp = Date.now();
      const created = recipients.map((userId, index) => ({
        id: `${stamp}-${index}-${userId}`,
        userId,
        opportunityId: event.id,
        title: event.title,
        message,
        createdAt,
      }));

      // Each notice goes into the inbox of the person it names: the writer is
      // an admin cancelling somebody else's shift, so their own store is the
      // wrong place for it.
      recipients.forEach((userId) => {
        void signUpRepository
          .addNotices(
            userId,
            created.filter((notice) => notice.userId === userId)
          )
          .catch(() => undefined);
      });
    },
    [viewerId]
  );

  // The event's own list is the only record of who is in, so signing up and
  // backing out are the same edit to it. Every count and name renders from
  // here, which is why a withdrawn name can never linger on a card.
  const toggleOpportunitySignUp = useCallback(
    (opportunityId: number) => {
      setOpportunities((current) => {
        const event = current.find((entry) => entry.id === opportunityId);

        if (!event) {
          return current;
        }

        if (event.signedUpIds.includes(viewerId)) {
          return current.map((entry) =>
            entry.id === opportunityId
              ? {
                  ...entry,
                  signedUpIds: entry.signedUpIds.filter((id) => id !== viewerId),
                }
              : entry
          );
        }

        // A full shift stays full. Without a waitlist there is nowhere to put
        // another person, so nothing changes and nothing is written back.
        if (event.spots > 0 && event.signedUpIds.length >= event.spots) {
          return current;
        }

        return current.map((entry) =>
          entry.id === opportunityId
            ? { ...entry, signedUpIds: [...entry.signedUpIds, viewerId] }
            : entry
        );
      });
    },
    [viewerId]
  );

  // Somebody who loses access gives up the shifts they took in that project:
  // otherwise a removed or denied member keeps a spot nobody else can fill, and
  // the count on the shift and in the archive credits a person who cannot serve
  // it. `null` means the whole organization, which is what removing a member is.
  const dropSignUps = useCallback((projectId: number | null, userId: string) => {
    setOpportunities((current) =>
      current.map((event) =>
        (projectId === null || event.projectId === projectId) &&
        event.signedUpIds.includes(userId)
          ? { ...event, signedUpIds: event.signedUpIds.filter((id) => id !== userId) }
          : event
      )
    );
  }, []);

  const submitHours = useCallback(
    async (input: NewHourEntry) => {
      try {
        const stored = await hourRepository.submit(viewerId, input);
        setEntries((current) => [stored, ...current]);
        return null;
      } catch {
        // The store is the only record of truth, so a failed write adds nothing.
        return "Those hours could not be saved. Try again.";
      }
    },
    [viewerId]
  );

  const isSignedUp = useCallback(
    (opportunityId: number) => {
      const event = opportunities.find((entry) => entry.id === opportunityId);
      return event ? event.signedUpIds.includes(viewerId) : false;
    },
    [opportunities, viewerId]
  );

  // A project request only ever moves the viewer from "no membership" (or a
  // previous denial) to "pending"; approving is an admin action for later.
  const requestProjectAccess = useCallback(
    (projectId: number) => {
      const currentEntry = allProjectMemberships.find(
        (entry) => entry.projectId === projectId && entry.userId === viewerId
      );

      if (!currentEntry || currentEntry.status === "denied") {
        bumpRevision(projectId, viewerId);
      }

      setAllProjectMemberships((current) => {
        const existing = current.find(
          (entry) => entry.projectId === projectId && entry.userId === viewerId
        );

        if (existing && existing.status !== "denied") {
          return current;
        }

        const requested: ProjectMembership = {
          projectId,
          userId: viewerId,
          status: "pending",
        };

        return existing
          ? current.map((entry) => (entry === existing ? requested : entry))
          : [...current, requested];
      });
    },
    [allProjectMemberships, bumpRevision, viewerId]
  );

  // Only a request still waiting can be recalled. An approval or a denial is a
  // decision someone already made, so this never clears one by accident.
  const cancelProjectAccessRequest = useCallback(
    (projectId: number) => {
      const hasPending = allProjectMemberships.some(
        (entry) =>
          entry.projectId === projectId &&
          entry.userId === viewerId &&
          entry.status === "pending"
      );

      if (hasPending) {
        bumpRevision(projectId, viewerId);
      }

      setAllProjectMemberships((current) =>
        current.filter(
          (entry) =>
            !(
              entry.projectId === projectId &&
              entry.userId === viewerId &&
              entry.status === "pending"
            )
        )
      );
    },
    [allProjectMemberships, bumpRevision, viewerId]
  );

  const projectMemberships = useMemo(
    () => allProjectMemberships.filter((entry) => entry.userId === viewerId),
    [allProjectMemberships, viewerId]
  );

  const membershipsFor = useCallback(
    (projectId: number) =>
      allProjectMemberships.filter((entry) => entry.projectId === projectId),
    [allProjectMemberships]
  );

  const membershipsOf = useCallback(
    (userId: string) => allProjectMemberships.filter((entry) => entry.userId === userId),
    [allProjectMemberships]
  );

  const pendingRequestCount = useMemo(
    () => allProjectMemberships.filter((entry) => entry.status === "pending").length,
    [allProjectMemberships]
  );

  const setProjectMembership = useCallback(
    (projectId: number, userId: string, status: AccessStatus | null) => {
      const revision = bumpRevision(projectId, userId);

      setAllProjectMemberships((current) => {
        const existing = current.find(
          (entry) => entry.projectId === projectId && entry.userId === userId
        );
        const withoutEntry = current.filter(
          (entry) => !(entry.projectId === projectId && entry.userId === userId)
        );

        if (status === null) {
          return withoutEntry;
        }

        // A decision keeps whoever was already running the project running it,
        // including what the appointment overrode, so stepping down later
        // restores the status that was really there. A decision that denies or
        // un-approves the member ends the appointment instead.
        const keepsAppointment = status === "approved" && existing?.coordinator === true;

        return [
          ...withoutEntry,
          {
            projectId,
            userId,
            status,
            coordinator: keepsAppointment,
            statusBeforeCoordinator: keepsAppointment
              ? existing?.statusBeforeCoordinator
              : undefined,
            addedForCoordinator: keepsAppointment ? existing?.addedForCoordinator : undefined,
          },
        ];
      });

      // A project open to everyone needs no membership to sign up in, so only a
      // restricted one takes the shifts back when access is denied or removed.
      const project = projectsRef.current.find((entry) => entry.id === projectId);

      if (status !== "approved" && project && project.access !== "open") {
        dropSignUps(projectId, userId);
      }

      return revision;
    },
    [bumpRevision, dropSignUps]
  );

  const undoProjectDecision = useCallback(
    (projectId: number, userId: string, revision: number) => {
      // Undo only while this decision is still the latest one, so a later Add,
      // remove, coordinator change, or same-status decision is never overwritten.
      if (
        !isMembershipRevisionCurrent(
          membershipRevisionsRef.current,
          projectId,
          userId,
          revision
        )
      ) {
        return false;
      }

      setProjectMembership(projectId, userId, "pending");
      return true;
    },
    [setProjectMembership]
  );

  const setCoordinator = useCallback(
    (projectId: number, userId: string, coordinator: boolean) => {
      bumpRevision(projectId, userId);
      const membership = allProjectMemberships.find(
        (entry) => entry.projectId === projectId && entry.userId === userId
      );
      // Stepping down gives back the status the appointment overrode. If that is
      // not an approval (a request that was waiting), the member no longer has
      // access to a restricted project, and its shifts go with it. An
      // appointment that created the membership loses it entirely.
      const restoredStatus = membership?.statusBeforeCoordinator ?? membership?.status;
      const losesAccess =
        !coordinator &&
        membership?.coordinator === true &&
        projects.find((entry) => entry.id === projectId)?.access !== "open" &&
        (membership?.addedForCoordinator === true || restoredStatus !== "approved");

      setAllProjectMemberships((current) => {
        const existing = current.find(
          (entry) => entry.projectId === projectId && entry.userId === userId
        );

        // Running a project means belonging to it, so appointing someone who is
        // not in the project yet approves them at the same time. The membership
        // is marked as coming from the appointment, so stepping down again takes
        // it away instead of leaving access behind that nobody asked for.
        if (!existing) {
          return coordinator
            ? [
                ...current,
                {
                  projectId,
                  userId,
                  status: "approved" as const,
                  coordinator: true,
                  addedForCoordinator: true,
                },
              ]
            : current;
        }

        if (!coordinator && existing.addedForCoordinator) {
          return current.filter(
            (entry) => !(entry.projectId === projectId && entry.userId === userId)
          );
        }

        return current.map((entry) => {
          if (entry.projectId !== projectId || entry.userId !== userId) {
            return entry;
          }

          if (coordinator) {
            // Remember what the appointment overrode, so a request that was
            // waiting goes back to waiting if the admin changes their mind.
            return {
              ...entry,
              status: "approved" as const,
              coordinator: true,
              statusBeforeCoordinator:
                entry.status === "approved" ? entry.statusBeforeCoordinator : entry.status,
            };
          }

          const { statusBeforeCoordinator, ...rest } = entry;
          return {
            ...rest,
            status: statusBeforeCoordinator ?? entry.status,
            coordinator: false,
          };
        });
      });

      if (losesAccess) {
        dropSignUps(projectId, userId);
      }
    },
    [allProjectMemberships, bumpRevision, dropSignUps, projects]
  );

  const setMemberRole = useCallback(
    (userId: string, role: OrganizationRole) => {
      // A live code carries the role it was made with, so a role change makes
      // every code issued under the old one stale.
      void enrollmentGrantRepository.revokeForUser(userId).catch(() => undefined);

      setRosterMembers((current) => {
        if (current.some((member) => member.id === userId)) {
          return current.map((member) =>
            member.id === userId ? { ...member, role } : member
          );
        }

        // Someone who registered on this device lives in the session, not the
        // seeded roster, until a role is set on them. Their name comes from the
        // roster the UI already shows, never from whoever is signed in.
        const known = members.find((member) => member.id === userId);
        return [...current, { id: userId, name: known?.name ?? "Unknown member", role }];
      });
    },
    [members]
  );

  const addMember = useCallback(
    async (member: { id: string; name: string; role: OrganizationRole }): Promise<string | null> => {
      // A failed read leaves the seeds in `rosterMembers`. Saving them would
      // replace the stored roster, so read again and save on top of the answer.
      const base = rosterHydrated ? rosterMembers : await retryRoster();

      if (!base) {
        return "The roster did not load. Try again in a moment.";
      }

      const listed = base.some((entry) => entry.id === member.id);
      const next = listed ? base : [...base, member];

      try {
        await rosterRepository.save(next);
      } catch {
        return "The roster did not save. Try again.";
      }

      setRosterMembers((current) =>
        current.some((entry) => entry.id === member.id) ? current : [...current, member]
      );

      return null;
    },
    [rosterHydrated, rosterMembers, retryRoster]
  );

  const removeMember = useCallback(
    async (userId: string): Promise<string | null> => {
      // The hours go first: if the store refuses, nothing has changed yet and
      // the admin can try again, instead of the roster losing someone whose
      // hours are still on the phone.
      try {
        await hourRepository.removeForUser(userId);
      } catch {
        return "Their hours could not be removed. Try again.";
      }

      // Somebody who left cannot come back with a code made before they left.
      void enrollmentGrantRepository.revokeForUser(userId).catch(() => undefined);

      allProjectMemberships
        .filter((entry) => entry.userId === userId)
        .forEach((entry) => bumpRevision(entry.projectId, userId));

      setRosterMembers((current) => current.filter((member) => member.id !== userId));
      setAllProjectMemberships((current) =>
        current.filter((entry) => entry.userId !== userId)
      );
      // Nobody who left the organization keeps a spot on a shift.
      dropSignUps(null, userId);
      setEntries((current) => current.filter((entry) => entry.userId !== userId));

      return null;
    },
    [allProjectMemberships, bumpRevision, dropSignUps]
  );

  const createProject = useCallback((input: ProjectInput) => {
    setProjects((current) => {
      const nextId = current.reduce((max, project) => Math.max(max, project.id), 0) + 1;
      return [...current, { id: nextId, ...input }];
    });
  }, []);

  const updateProject = useCallback(
    (projectId: number, input: Partial<ProjectInput>) => {
      const wasOpen =
        projects.find((project) => project.id === projectId)?.access === "open";

      setProjects((current) =>
        current.map((project) =>
          project.id === projectId ? { ...project, ...input } : project
        )
      );

      // A project that stops being open keeps only the sign-ups it can honour:
      // an admin can sign up anywhere, a restricted project needs an approved
      // membership, and everybody else took their spot under the open rules and
      // cannot take it now. Open projects are left alone.
      if (!wasOpen || input.access === undefined || input.access === "open") {
        return;
      }

      const admins = new Set(
        members.filter((member) => member.role === "admin").map((member) => member.id)
      );
      const approved = new Set(
        allProjectMemberships
          .filter((entry) => entry.projectId === projectId && entry.status === "approved")
          .map((entry) => entry.userId)
      );
      const canStillSignUp = (userId: string) => admins.has(userId) || approved.has(userId);

      // Those who lose their spot are told before the list changes, since the
      // message is addressed to the people the event no longer holds.
      opportunities
        .filter((event) => event.projectId === projectId)
        .forEach((event) => {
          const dropped = event.signedUpIds.filter((id) => !canStillSignUp(id));

          if (dropped.length > 0) {
            writeNotices(
              event,
              `“${event.title}” is no longer open to everyone, so your sign-up was removed.`,
              dropped
            );
          }
        });

      setOpportunities((current) =>
        current.map((event) => {
          if (event.projectId !== projectId) {
            return event;
          }

          const kept = event.signedUpIds.filter(canStillSignUp);
          return kept.length === event.signedUpIds.length
            ? event
            : { ...event, signedUpIds: kept };
        })
      );
    },
    [allProjectMemberships, members, opportunities, projects, writeNotices]
  );

  const createOpportunity = useCallback((input: OpportunityInput) => {
    setOpportunities((current) => {
      // Above every id on the calendar, seeded ones included, so a new shift
      // can never take the id of a seeded shift that was cancelled.
      const nextId =
        [...current, ...OPPORTUNITIES].reduce(
          (max, opportunity) => Math.max(max, opportunity.id),
          0
        ) + 1;

      return [...current, { id: nextId, ...input, signedUpIds: [] }];
    });
  }, []);

  const updateOpportunity = useCallback(
    (opportunityId: number, input: OpportunityInput) => {
      const previous = opportunities.find((entry) => entry.id === opportunityId);
      const next = input;

      setOpportunities((current) =>
        current.map((event) =>
          event.id === opportunityId
            ? // The event keeps its id and its sign-ups; only what the form asks
              // about changes. A project shift cannot be cut below the people
              // already in it, and the floor comes from the list this update
              // actually writes: another sign-up may have landed in the same
              // batch. An organization-wide event has no spots.
              {
                ...event,
                ...next,
                spots:
                  next.projectId === null
                    ? next.spots
                    : Math.max(next.spots, event.signedUpIds.length),
              }
            : event
        )
      );

      if (!previous) {
        return;
      }

      const changes: string[] = [];

      if (previous.title !== next.title) {
        changes.push(`renamed to “${next.title}”`);
      }

      if (previous.startsAt !== next.startsAt || previous.endsAt !== next.endsAt) {
        changes.push(`moved to ${eventWhenLabel(next.startsAt, next.endsAt)}`);
      }

      if (previous.where !== next.where) {
        changes.push(next.where ? `now at ${next.where}` : "no longer has a location");
      }

      if (changes.length > 0) {
        writeNotices(previous, `“${previous.title}” ${changes.join(" · ")}.`);
      }
    },
    [opportunities, writeNotices]
  );

  const cancelOpportunity = useCallback(
    (opportunityId: number) => {
      const event = opportunities.find((entry) => entry.id === opportunityId);

      // Taking the event away takes its sign-ups with it — they live on it.
      setOpportunities((current) => current.filter((entry) => entry.id !== opportunityId));

      if (event) {
        writeNotices(event, `“${event.title}” was cancelled.`);
      }
    },
    [opportunities, writeNotices]
  );

  const shiftNotices = useMemo(
    () => notices.filter((notice) => notice.userId === viewerId),
    [notices, viewerId]
  );

  // Only what was on screen is dismissed: the card shows a few of a longer
  // list, and the rest has to survive to be shown next.
  const dismissShiftNotices = useCallback(
    (noticeIds: string[]) => {
      const dismissed = new Set(noticeIds);
      setNotices((current) =>
        current.filter(
          (notice) => !(notice.userId === viewerId && dismissed.has(notice.id))
        )
      );
    },
    [viewerId]
  );

  const myCalendarEvents = useMemo(
    () =>
      opportunities.filter(
        (event) => event.projectId === null || event.signedUpIds.includes(viewerId)
      ),
    [opportunities, viewerId]
  );

  const opportunitiesInProject = useCallback(
    (projectId: number) => opportunities.filter((opportunity) => opportunity.projectId === projectId),
    [opportunities]
  );

  const submissions = useMemo(
    () => entries.filter((entry) => entry.userId === viewerId),
    [entries, viewerId]
  );

  const hoursFor = useCallback(
    (userId: string) => entries.filter((entry) => entry.userId === userId),
    [entries]
  );

  const personalHours = useMemo(() => sumHours(submissions), [submissions]);
  const organizationTotalHours = useMemo(() => sumHours(entries), [entries]);
  const volunteerCount = members.length;

  // The seven-day window moves while the dashboard is open: an entry that ages
  // out has to leave the total without waiting for the next submission.
  const [weekTick, setWeekTick] = useState(0);

  useEffect(() => {
    const now = Date.now();
    const nextCutoff = entries
      .map((entry) => Date.parse(entry.createdAt) + WEEK_MS)
      .filter((cutoff) => cutoff > now)
      .sort((a, b) => a - b)[0];

    if (nextCutoff === undefined) {
      return;
    }

    const timer = setTimeout(
      () => setWeekTick((tick) => tick + 1),
      // Long waits are capped so the timer stays inside the platform's range;
      // it recomputes when it fires.
      Math.min(nextCutoff - now, 24 * 60 * 60 * 1000)
    );

    return () => clearTimeout(timer);
  }, [entries, weekTick]);

  // Coming back to the app is another chance for an entry to have aged out.
  useEffect(() => {
    const subscription = DeviceAppState.addEventListener("change", (state) => {
      if (state === "active") {
        setWeekTick((tick) => tick + 1);
      }
    });

    return () => subscription.remove();
  }, []);

  const hoursThisWeek = useMemo(() => {
    const since = Date.now() - WEEK_MS;
    return sumHours(entries.filter((entry) => Date.parse(entry.createdAt) >= since));
    // weekTick stands for the clock moving, not for the data changing.
  }, [entries, weekTick]);

  const hoursByProject = useMemo(
    () =>
      projects
        .map((project) => ({
          project,
          hours: sumHours(submissions.filter((entry) => entry.projectId === project.id)),
        }))
        .filter((row) => row.hours > 0)
        .sort((a, b) => b.hours - a.hours),
    [projects, submissions]
  );

  const organizationHoursByProject = useMemo(
    () =>
      projects
        .map((project) => ({
          project,
          hours: sumHours(entries.filter((entry) => entry.projectId === project.id)),
        }))
        .filter((row) => row.hours > 0)
        .sort((a, b) => b.hours - a.hours),
    [entries, projects]
  );

  const recentHours = useMemo(() => entries.slice(0, 6), [entries]);

  const roster = useMemo<RosterEntry[]>(
    () =>
      members
        .map((member) => {
          const rows = entries.filter((entry) => entry.userId === member.id);

          return {
            ...member,
            hours: sumHours(rows),
            lastLoggedAt: rows.length > 0 ? rows[0].createdAt : null,
          };
        })
        .sort(compareByLastName),
    [entries, members]
  );

  // Assembled on every render rather than memoised: every field is state or a
  // memo of it, so the value already changes exactly when the state does, and
  // there is no second dependency list to keep in step with this object.
  const value: AppState = {
    organization: CURRENT_ORGANIZATION,
    organizationTotalHours,
    hoursThisWeek,
    volunteerCount,
    personalHours,
    viewerId,
    viewerRole,
    members,
    roster,
    projects,
    opportunities,
    calendarFailed,
    calendarReady: !calendarFailed && loadedFor === viewerKey,
    retryCalendar,
    myCalendarEvents,
    opportunitiesInProject,
    createOpportunity,
    updateOpportunity,
    cancelOpportunity,
    isSignedUp,
    toggleOpportunitySignUp,
    shiftNotices,
    dismissShiftNotices,
    projectMemberships,
    membershipsOf,
    requestProjectAccess,
    cancelProjectAccessRequest,
    pendingRequestCount,
    createProject,
    updateProject,
    membershipsFor,
    setProjectMembership,
    undoProjectDecision,
    setCoordinator,
    setMemberRole,
    addMember,
    removeMember,
    submissions,
    hoursByProject,
    organizationHoursByProject,
    recentHours,
    hoursFor,
    submitHours,
    yearlyGoalHours,
    yearlyGoalReady,
    setYearlyGoal,
    reminderSettings,
    reminderSettingsReady,
    updateReminderSettings,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

/**
 * Reads the app state from context. Throws when rendered outside
 * `AppStateProvider` so a missing provider fails loudly instead of silently
 * rendering empty screens.
 */
export function useAppState() {
  const state = useContext(AppStateContext);

  if (!state) {
    throw new Error("useAppState must be used inside an AppStateProvider.");
  }

  return state;
}
