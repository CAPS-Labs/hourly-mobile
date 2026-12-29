export type OrganizationRole = "member" | "admin";

export type OrganizationMembership = {
  organizationId: string;
  userId: string;
  role: OrganizationRole;
  personalHours: number;
};

export type Organization = {
  id: number;
  name: string;
  slogan: string;
};

/**
 * Who can see a project and sign up for what is inside it.
 * - "open":    every member can see it and sign up.
 * - "request": every member can see it, but must be approved to sign up.
 * - "invite":  only approved members can see it at all.
 */
export type ProjectAccess = "open" | "request" | "invite";

export type AccessStatus = "pending" | "approved" | "denied";

export type Project = {
  id: number;
  name: string;
  description: string;
  access: ProjectAccess;
};

/** A member's standing inside one project. */
export type ProjectMembership = {
  projectId: number;
  userId: string;
  status: AccessStatus;
  /** Runs this project: edits it, its opportunities and its join requests. */
  coordinator?: boolean;
  /**
   * The membership exists only because somebody was appointed coordinator of a
   * project they were not in: stepping down takes it away again.
   */
  addedForCoordinator?: boolean;
  /**
   * The status an appointment overrode — a pending request it approved — put
   * back when the coordinator role is taken away again.
   */
  statusBeforeCoordinator?: AccessStatus;
};

/** Someone who belongs to the organization. */
export type Member = {
  id: string;
  name: string;
  role: OrganizationRole;
};

/**
 * Something on the calendar. With a `projectId` it is a shift inside that
 * project, and members of the project can sign up for it; with `null` it is an
 * organization-wide event every member sees, with nothing to sign up for.
 *
 * `startsAt`/`endsAt` are the only source of truth for when it happens: the
 * labels people read ("Sat, Nov 14 · 7:00 – 10:00 AM") are derived from them in
 * domain/dates so the calendar and the project list can never disagree.
 */
export type Opportunity = {
  id: number;
  /** The project the shift belongs to, or null for an organization-wide event. */
  projectId: number | null;
  title: string;
  /** ISO timestamp. */
  startsAt: string;
  /** ISO timestamp, after `startsAt`. */
  endsAt: string;
  where: string;
  /** How many people are needed. Zero for an informational organization event. */
  spots: number;
  /**
   * Everyone signed up for it, by member id: the only record of who is in. The
   * viewer is added and removed here too, so a name list and a spot count can
   * never tell different stories.
   */
  signedUpIds: string[];
};

/**
 * Shifts kept together because they share an audience: one project's shifts,
 * or the organization's. `cancelledIds` names the seeded shifts that audience
 * has taken off its calendar, which is enough to hide a seeded one.
 */
export type ShiftSlice = {
  events: Opportunity[];
  cancelledIds: number[];
};

/**
 * A change to a shift the member is signed up for, written when an admin moves
 * or cancels it. The app has no mail or push server yet, so these are delivered
 * in the app itself and kept with the sign-ups until dismissed.
 */
export type ShiftNotice = {
  id: string;
  /** The member being told. */
  userId: string;
  /** The event it is about; the event itself may already be gone. */
  opportunityId: number;
  /** The shift's title at the moment it changed. */
  title: string;
  /** One sentence: what happened. */
  message: string;
  /** ISO timestamp of when the notice was written. */
  createdAt: string;
};

/**
 * Whether an hours entry counts toward the organization's goal. Entries saved
 * before this status existed have no value and count as approved.
 */
export type HourApprovalStatus = "approved" | "pending" | "denied";

export type HourEntry = {
  id: number;
  /** The member whose hours these are. */
  userId: string;
  hours: number;
  /** The project the hours were served in, or null when it was never posted. */
  projectId: number | null;
  /** The name typed for an unposted project; empty when the project was posted. */
  projectName: string;
  notes: string;
  /** ISO timestamp of when the hours were logged. */
  createdAt: string;
  /** Only approved hours count toward the year goal. */
  status?: HourApprovalStatus;
};

/**
 * One goal period: the organization-wide hours requirement and the date range
 * it applies to. Each period keeps its own settings, so editing the current
 * period never changes a past one.
 */
export type GoalPeriod = {
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  startDate: string;
  /** Local calendar date, YYYY-MM-DD, after startDate. */
  endDate: string;
  requiredHours: number;
};

/** The current goal period plus the periods that came before it. */
export type YearGoalSettings = {
  current: GoalPeriod;
  history: GoalPeriod[];
};

/** A member's choice for the local hour-log reminders. */
export type ReminderSettings = {
  enabled: boolean;
  /** Local hour, 0 to 23. */
  hour: number;
  /** Local minute, 0 to 59. */
  minute: number;
};
