import type { Member, Opportunity } from "../types/models";

/**
 * Everyone signed up for an event, the viewer included when they are in it.
 * Ids are deduped: a seeded sign-up that happens to be the signed-in member is
 * still one person, not two.
 */
export function attendeeIds(
  event: Opportunity,
  viewerId: string,
  viewerSignedUp: boolean
): string[] {
  const ids = viewerSignedUp ? [...event.signedUpIds, viewerId] : event.signedUpIds;
  return Array.from(new Set(ids));
}

/** Everyone in the event: other members plus the viewer when they signed up. */
export function filledSpots(
  event: Opportunity,
  viewerId: string,
  viewerSignedUp: boolean
): number {
  return attendeeIds(event, viewerId, viewerSignedUp).length;
}

/** Places still open. Never negative, however the numbers were seeded. */
export function spotsLeft(
  event: Opportunity,
  viewerId: string,
  viewerSignedUp: boolean
): number {
  return Math.max(0, event.spots - filledSpots(event, viewerId, viewerSignedUp));
}

/** Who is signed up, by name, in the order the event stores them. */
export function attendees(
  event: Opportunity,
  members: Member[],
  viewerId: string,
  viewerSignedUp: boolean
): Member[] {
  return attendeeIds(event, viewerId, viewerSignedUp)
    .map((id) => members.find((member) => member.id === id))
    .filter((member): member is Member => Boolean(member));
}

/** Everyone signed up for an event, by name, alphabetical. */
export function attendeeNames(
  event: Opportunity,
  members: Member[],
  viewerId: string,
  viewerSignedUp: boolean
): string[] {
  return attendees(event, members, viewerId, viewerSignedUp)
    .map((member) => member.name)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

export function hasEnded(event: Opportunity, now: number = Date.now()): boolean {
  return Date.parse(event.endsAt) < now;
}

/** The hours serving the whole event would earn, rounded to one decimal. */
export function eventHours(event: Opportunity): number {
  const hours = (Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 3_600_000;
  return Math.max(0, Math.round(hours * 10) / 10);
}

/** Calendar order: soonest first. */
export function byStart(a: Opportunity, b: Opportunity): number {
  return Date.parse(a.startsAt) - Date.parse(b.startsAt);
}
