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

export type Opportunity = {
  id: number;
  projectId: number;
  title: string;
  when: string;
  where: string;
  spots: number;
};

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
};
