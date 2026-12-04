import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  PROJECTS,
  PROJECT_MEMBERSHIPS,
  CURRENT_ORGANIZATION,
  CURRENT_USER_ID,
  MEMBERS,
  OPPORTUNITIES,
} from "../data/mockData";
import { hourRepository, NewHourEntry } from "../data/hourRepository";
import { MOCK_MEMBER } from "../data/mockAuth";
import { useAuth } from "./AuthContext";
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
  signedUpOpportunityIds: number[];
  isSignedUp: (opportunityId: number) => boolean;
  toggleOpportunitySignUp: (opportunityId: number) => void;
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
  ) => void;
  /** Give or take away the running of one project. */
  setCoordinator: (projectId: number, userId: string, coordinator: boolean) => void;
  setMemberRole: (userId: string, role: OrganizationRole) => void;
  /** Remove someone and everything they were part of. */
  removeMember: (userId: string) => void;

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
};

const AppStateContext = createContext<AppState | null>(null);

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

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
 * sign-ups and everyone's hours. Everything here is session-local mock data.
 */
export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();

  // The viewer the tabs act as is whoever the auth gate signed in, and the
  // membership id travels with the session.
  const viewerId = session?.userId ?? CURRENT_USER_ID;
  const viewerName = session?.displayName ?? MOCK_MEMBER.displayName;

  const [rosterMembers, setRosterMembers] = useState<Member[]>(MEMBERS);
  const [projects, setProjects] = useState<Project[]>(PROJECTS);
  const [opportunities, setOpportunities] = useState<Opportunity[]>(OPPORTUNITIES);
  // Seeded with one shift ahead and one already served, so the member calendar
  // has a sign-up to show and a past event that can prefill an hours entry.
  // Both are open projects, so this holds for whoever signs in.
  const [signedUpOpportunityIds, setSignedUpOpportunityIds] = useState<number[]>([6, 9]);
  const [entries, setEntries] = useState<HourEntry[]>([]);
  const [allProjectMemberships, setAllProjectMemberships] =
    useState<ProjectMembership[]>(PROJECT_MEMBERSHIPS);

  // Management powers follow the roster, so a grant made from the roster (or
  // the developer stand-in) takes effect immediately.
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

  const toggleOpportunitySignUp = useCallback((opportunityId: number) => {
    const event = opportunities.find((entry) => entry.id === opportunityId);
    const listed =
      signedUpOpportunityIds.includes(opportunityId) ||
      (event?.signedUpIds.includes(viewerId) ?? false);

    // Withdrawing has to clear the name from the event as well: otherwise the
    // project card would keep listing someone who just backed out.
    if (event?.signedUpIds.includes(viewerId)) {
      setOpportunities((current) =>
        current.map((entry) =>
          entry.id === opportunityId
            ? { ...entry, signedUpIds: entry.signedUpIds.filter((id) => id !== viewerId) }
            : entry
        )
      );
    }

    setSignedUpOpportunityIds((current) =>
      listed ? current.filter((id) => id !== opportunityId) : [...current, opportunityId]
    );
  }, [opportunities, signedUpOpportunityIds, viewerId]);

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
      if (signedUpOpportunityIds.includes(opportunityId)) {
        return true;
      }

      // An event can already list the viewer among its sign-ups — the seeded
      // ones do — so the shift's button agrees with the name on the card.
      const event = opportunities.find((entry) => entry.id === opportunityId);
      return event ? event.signedUpIds.includes(viewerId) : false;
    },
    [opportunities, signedUpOpportunityIds, viewerId]
  );

  // A project request only ever moves the viewer from "no membership" (or a
  // previous denial) to "pending"; approving is an admin action for later.
  const requestProjectAccess = useCallback(
    (projectId: number) => {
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
    [viewerId]
  );

  // Only a request still waiting can be recalled. An approval or a denial is a
  // decision someone already made, so this never clears one by accident.
  const cancelProjectAccessRequest = useCallback(
    (projectId: number) => {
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
    [viewerId]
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

        // A decision keeps whoever was already running the project running it.
        return [
          ...withoutEntry,
          { projectId, userId, status, coordinator: existing?.coordinator },
        ];
      });
    },
    []
  );

  const setCoordinator = useCallback(
    (projectId: number, userId: string, coordinator: boolean) => {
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
    },
    []
  );

  const setMemberRole = useCallback(
    (userId: string, role: OrganizationRole) => {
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

  const removeMember = useCallback((userId: string) => {
    setRosterMembers((current) => current.filter((member) => member.id !== userId));
    setAllProjectMemberships((current) =>
      current.filter((entry) => entry.userId !== userId)
    );
    // The store keeps the hours, so it has to forget them too: otherwise the
    // next read of it brings a removed volunteer's hours back into the totals.
    void hourRepository.removeForUser(userId).catch(() => undefined);
    setEntries((current) => current.filter((entry) => entry.userId !== userId));
  }, []);

  const createProject = useCallback((input: ProjectInput) => {
    setProjects((current) => {
      const nextId = current.reduce((max, project) => Math.max(max, project.id), 0) + 1;
      return [...current, { id: nextId, ...input }];
    });
  }, []);

  const updateProject = useCallback((projectId: number, input: Partial<ProjectInput>) => {
    setProjects((current) =>
      current.map((project) =>
        project.id === projectId ? { ...project, ...input } : project
      )
    );
  }, []);

  const createOpportunity = useCallback((input: OpportunityInput) => {
    setOpportunities((current) => {
      const nextId = current.reduce((max, opportunity) => Math.max(max, opportunity.id), 0) + 1;
      return [...current, { id: nextId, ...input, signedUpIds: [] }];
    });
  }, []);

  const updateOpportunity = useCallback(
    (opportunityId: number, input: OpportunityInput) => {
      setOpportunities((current) =>
        current.map((event) =>
          event.id === opportunityId
            ? // The event keeps its id and its sign-up count; only what the form
              // asks about changes.
              { ...event, ...input }
            : event
        )
      );
    },
    []
  );

  const cancelOpportunity = useCallback((opportunityId: number) => {
    setOpportunities((current) => current.filter((event) => event.id !== opportunityId));
    // A sign-up for an event nobody can attend any more is dead weight.
    setSignedUpOpportunityIds((current) => current.filter((id) => id !== opportunityId));
  }, []);

  const myCalendarEvents = useMemo(
    () =>
      opportunities.filter(
        (event) => event.projectId === null || isSignedUp(event.id)
      ),
    [opportunities, isSignedUp]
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

  const hoursThisWeek = useMemo(() => {
    const since = Date.now() - WEEK_MS;
    return sumHours(entries.filter((entry) => Date.parse(entry.createdAt) >= since));
  }, [entries]);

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

  const value: AppState = useMemo(
    () => ({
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
      myCalendarEvents,
      opportunitiesInProject,
      createOpportunity,
      updateOpportunity,
      cancelOpportunity,
      signedUpOpportunityIds,
      isSignedUp,
      toggleOpportunitySignUp,
      projectMemberships,
      membershipsOf,
      requestProjectAccess,
      cancelProjectAccessRequest,
      pendingRequestCount,
      createProject,
      updateProject,
      membershipsFor,
      setProjectMembership,
      setCoordinator,
      setMemberRole,
      removeMember,
      submissions,
      hoursByProject,
      organizationHoursByProject,
      recentHours,
      hoursFor,
      submitHours,
    }),
    [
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
      myCalendarEvents,
      opportunitiesInProject,
      createOpportunity,
      updateOpportunity,
      cancelOpportunity,
      signedUpOpportunityIds,
      isSignedUp,
      toggleOpportunitySignUp,
      projectMemberships,
      membershipsOf,
      requestProjectAccess,
      cancelProjectAccessRequest,
      pendingRequestCount,
      createProject,
      updateProject,
      membershipsFor,
      setProjectMembership,
      setCoordinator,
      setMemberRole,
      removeMember,
      submissions,
      hoursByProject,
      organizationHoursByProject,
      recentHours,
      hoursFor,
      submitHours,
    ]
  );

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
