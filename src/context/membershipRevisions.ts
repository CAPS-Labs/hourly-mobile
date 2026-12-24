/** One revision number per membership, keyed by project and user. */
export type MembershipRevisions = Record<string, number>;

function membershipRevisionKey(projectId: number, userId: string): string {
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

/** True only when the membership still carries the revision being undone. */
export function isMembershipRevisionCurrent(
  revisions: MembershipRevisions,
  projectId: number,
  userId: string,
  revision: number
): boolean {
  return revisions[membershipRevisionKey(projectId, userId)] === revision;
}
