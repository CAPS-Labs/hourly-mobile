import type { AccessStatus, ProjectMembership } from "../types/models";

/** One revision number per membership, keyed by project and user. */
export type MembershipRevisions = Record<string, number>;

export function membershipRevisionKey(projectId: number, userId: string): string {
  return `${projectId}:${userId}`;
}

/** Raises and returns the revision for one membership after a change. */
export function bumpMembershipRevision(
  revisions: MembershipRevisions,
  projectId: number,
  userId: string
): number {
  const key = membershipRevisionKey(projectId, userId);
  const next = (revisions[key] ?? 0) + 1;
  revisions[key] = next;
  return next;
}

/**
 * True only when the membership still carries the revision from the decision
 * being undone and its status still matches that decision.
 */
export function canUndoMembershipDecision(
  revisions: MembershipRevisions,
  memberships: readonly ProjectMembership[],
  projectId: number,
  userId: string,
  decision: AccessStatus,
  revision: number
): boolean {
  if (revisions[membershipRevisionKey(projectId, userId)] !== revision) {
    return false;
  }

  const existing = memberships.find(
    (entry) => entry.projectId === projectId && entry.userId === userId
  );

  return !!existing && existing.status === decision;
}
