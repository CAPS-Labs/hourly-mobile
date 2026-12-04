import type { Member, Opportunity, ShiftSlice } from "../types/models";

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

/**
 * Shifts the viewer is already in that run at the same time as this one. Two
 * commitments at once is usually a mistake, so the app asks before letting one
 * more in — but it never refuses.
 */
export function overlappingSignUps(
  event: Opportunity,
  opportunities: Opportunity[],
  viewerId: string
): Opportunity[] {
  const starts = Date.parse(event.startsAt);
  const ends = Date.parse(event.endsAt);

  return opportunities.filter(
    (other) =>
      other.id !== event.id &&
      other.projectId !== null &&
      other.signedUpIds.includes(viewerId) &&
      Date.parse(other.startsAt) < ends &&
      Date.parse(other.endsAt) > starts
  );
}

export function hasEnded(event: Opportunity, now: number = Date.now()): boolean {
  return Date.parse(event.endsAt) < now;
}

/** How long a finished shift stays in its project's archive, in days. */
export const ARCHIVE_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The records still held: everything whose archive page is not past its date.
 * Clearing the rest frees space and costs the admin nothing, because the hours
 * people logged are separate records: the totals and project shares stay put.
 */
export function keptRecords(
  events: Opportunity[],
  now: number = Date.now()
): Opportunity[] {
  const cutoff = now - ARCHIVE_RETENTION_DAYS * DAY_MS;
  return events.filter((event) => Date.parse(event.endsAt) >= cutoff);
}

/** The shifts in a project that can still be joined, soonest first. */
export function upcomingOpportunities(
  events: Opportunity[],
  now: number = Date.now()
): Opportunity[] {
  return events.filter((event) => !hasEnded(event, now)).sort(byStart);
}

/** Finished shifts kept for viewing, most recently finished first. */
export function archivedOpportunities(
  events: Opportunity[],
  now: number = Date.now()
): Opportunity[] {
  return keptRecords(events, now)
    .filter((event) => hasEnded(event, now))
    .sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt));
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

/** The parts of a shift an admin's form can change. */
function sameDetails(a: Opportunity, b: Opportunity) {
  return (
    a.title === b.title &&
    a.projectId === b.projectId &&
    a.startsAt === b.startsAt &&
    a.endsAt === b.endsAt &&
    a.where === b.where &&
    a.spots === b.spots
  );
}

/**
 * The calendar part of a snapshot, taken from what is on the calendar: the
 * shifts this device created or edited, and the ids of seeded shifts it took
 * off the list. An untouched seeded shift is left out, so its dates keep
 * following the calendar instead of freezing on the day it was first shown.
 *
 * A cancellation is read from the list itself, never from what survives
 * retention: a shift that merely aged out was not cancelled by anyone.
 */
export function calendarToStore(
  seeded: Opportunity[],
  all: Opportunity[]
): { events: Opportunity[]; cancelledIds: number[] } {
  const listed = new Set(all.map((event) => event.id));

  return {
    events: keptRecords(all).filter((event) => {
      const original = seeded.find((entry) => entry.id === event.id);
      return !original || !sameDetails(original, event);
    }),
    cancelledIds: seeded
      .filter((event) => !listed.has(event.id))
      .map((event) => event.id),
  };
}

/**
 * The seeded calendar with this device's record laid over it: a cancelled
 * shift stays gone, a saved shift replaces the seeded one it was edited from,
 * and shifts that only exist here are added after them. Saved records past
 * their archive keep-by date are dropped as they load; the seeded calendar is
 * not this device's to delete, and its dates are rebuilt on every launch.
 */
/**
 * Sorts the shifts the app saves into the slices their audiences read: a
 * project's shifts go with the project, organization-wide ones with the
 * organization. A cancelled seeded shift follows the project its seed names.
 */
export function splitCalendarByAudience(
  seeded: Opportunity[],
  saved: { events: Opportunity[]; cancelledIds: number[] }
): { organization: ShiftSlice; projects: Map<number, ShiftSlice> } {
  const organization: ShiftSlice = { events: [], cancelledIds: [] };
  const projects = new Map<number, ShiftSlice>();
  const sliceFor = (projectId: number) => {
    const existing = projects.get(projectId);

    if (existing) {
      return existing;
    }

    const created: ShiftSlice = { events: [], cancelledIds: [] };
    projects.set(projectId, created);
    return created;
  };

  saved.events.forEach((event) => {
    if (event.projectId === null) {
      organization.events.push(event);
      return;
    }

    sliceFor(event.projectId).events.push(event);
  });

  saved.cancelledIds.forEach((id) => {
    const projectId = seeded.find((event) => event.id === id)?.projectId ?? null;

    if (projectId === null) {
      organization.cancelledIds.push(id);
      return;
    }

    sliceFor(projectId).cancelledIds.push(id);
  });

  return { organization, projects };
}

export function mergeCalendar(
  seeded: Opportunity[],
  saved: Opportunity[],
  cancelledIds: number[],
  now: number = Date.now()
): Opportunity[] {
  const cancelled = new Set(cancelledIds);
  const kept = keptRecords(saved, now);
  const savedById = new Map(kept.map((event) => [event.id, event]));
  const seededIds = new Set(seeded.map((event) => event.id));

  return [
    ...seeded
      .filter((event) => !cancelled.has(event.id))
      .map((event) => savedById.get(event.id) ?? event),
    ...kept.filter((event) => !seededIds.has(event.id)).sort((a, b) => a.id - b.id),
  ];
}
