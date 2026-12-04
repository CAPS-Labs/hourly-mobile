import type { Opportunity } from "../types/models";

/** Everyone in the event: other members plus the viewer when they signed up. */
export function filledSpots(event: Opportunity, viewerSignedUp: boolean): number {
  return event.signUpCount + (viewerSignedUp ? 1 : 0);
}

/** Places still open. Never negative, however the numbers were seeded. */
export function spotsLeft(event: Opportunity, viewerSignedUp: boolean): number {
  return Math.max(0, event.spots - filledSpots(event, viewerSignedUp));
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
