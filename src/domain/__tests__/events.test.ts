import {
  attendeeIds,
  attendeeNames,
  archivedOpportunities,
  calendarToStore,
  eventHours,
  hasEnded,
  keptRecords,
  mergeCalendar,
  overlappingSignUps,
  spotsLeft,
  splitCalendarByAudience,
  upcomingOpportunities,
} from "../events";
import type { Member, Opportunity } from "../../types/models";

const members: Member[] = [
  { id: "u1", name: "Zoe Adams", role: "member" },
  { id: "u2", name: "Amy Baker", role: "admin" },
];

const event = (overrides: Partial<Opportunity> = {}): Opportunity => ({
  id: 1,
  projectId: 1,
  title: "Shift",
  startsAt: "2026-12-30T10:00:00.000Z",
  endsAt: "2026-12-30T12:00:00.000Z",
  where: "Hall",
  spots: 2,
  signedUpIds: ["u2"],
  ...overrides,
});

describe("event helpers", () => {
  it("dedupes attendees and never reports negative open spots", () => {
    const shift = event({ signedUpIds: ["u2", "u2"] });

    expect(attendeeIds(shift, "u1", true)).toEqual(["u2", "u1"]);
    expect(attendeeIds(shift, "u1", false)).toEqual(["u2"]);
    expect(spotsLeft(shift, "u1", true)).toBe(0);
    expect(spotsLeft(event({ spots: 1, signedUpIds: ["u1", "u2"] }), "u1", false)).toBe(0);
  });

  it("lists attendee names alphabetically", () => {
    const shift = event({ signedUpIds: ["u1"] });

    expect(attendeeNames(shift, members, "u2", true)).toEqual(["Amy Baker", "Zoe Adams"]);
  });

  it("finds only other project shifts that overlap the viewer's sign-ups", () => {
    const target = event({ id: 1 });
    const overlapping = event({ id: 2, startsAt: "2026-12-30T11:00:00.000Z", endsAt: "2026-12-30T13:00:00.000Z" });
    const later = event({ id: 3, startsAt: "2026-12-30T13:00:00.000Z", endsAt: "2026-12-30T14:00:00.000Z" });
    const orgEvent = event({ id: 4, projectId: null, startsAt: "2026-12-30T10:30:00.000Z", endsAt: "2026-12-30T11:30:00.000Z" });

    expect(
      overlappingSignUps(target, [target, overlapping, later, orgEvent], "u2").map(
        (row) => row.id
      )
    ).toEqual([2]);
  });

  it("treats the exact end time as not ended and filters by retention", () => {
    const shift = event();
    const end = Date.parse(shift.endsAt);
    const now = Date.parse("2027-01-10T00:00:00.000Z");

    expect(hasEnded(shift, end)).toBe(false);
    expect(hasEnded(shift, end + 1)).toBe(true);
    expect(keptRecords([shift], now)).toEqual([shift]);
    expect(
      keptRecords([event({ endsAt: "2026-12-01T12:00:00.000Z" })], now)
    ).toEqual([]);
  });

  it("sorts upcoming and archived shifts", () => {
    const now = Date.parse("2026-12-30T11:00:00.000Z");
    const first = event({ id: 1, startsAt: "2026-12-31T10:00:00.000Z", endsAt: "2026-12-31T12:00:00.000Z" });
    const second = event({ id: 2, startsAt: "2026-12-30T12:00:00.000Z", endsAt: "2026-12-30T13:00:00.000Z" });
    const past = event({ id: 3, startsAt: "2026-12-29T10:00:00.000Z", endsAt: "2026-12-29T12:00:00.000Z" });

    expect(upcomingOpportunities([first, second, past], now).map((row) => row.id)).toEqual([
      2, 1,
    ]);
    expect(archivedOpportunities([first, second, past], now).map((row) => row.id)).toEqual([3]);
  });

  it("calculates event hours to one decimal and never below zero", () => {
    expect(
      eventHours(event({ startsAt: "2026-12-30T10:00:00.000Z", endsAt: "2026-12-30T12:20:00.000Z" }))
    ).toBe(2.3);
    expect(
      eventHours(event({ startsAt: "2026-12-30T12:00:00.000Z", endsAt: "2026-12-30T10:00:00.000Z" }))
    ).toBe(0);
  });

  it("stores edits to seeded shifts and cancellations", () => {
    const seeded = [event({ id: 1 }), event({ id: 2 })];
    const edited = { ...seeded[0], title: "Moved" };
    const added = event({ id: 5 });

    const stored = calendarToStore(seeded, [edited, added]);

    expect(stored.events).toEqual([edited, added]);
    expect(stored.cancelledIds).toEqual([2]);
  });

  it("splits saved shifts into organization and project slices", () => {
    const seeded = [event({ id: 1, projectId: 3 }), event({ id: 2, projectId: null })];
    const saved = {
      events: [event({ id: 10, projectId: null }), event({ id: 11, projectId: 3 })],
      cancelledIds: [1, 2],
    };

    const split = splitCalendarByAudience(seeded, saved);

    expect(split.organization).toEqual({
      events: [saved.events[0]],
      cancelledIds: [2],
    });
    expect(split.projects.get(3)).toEqual({
      events: [saved.events[1]],
      cancelledIds: [1],
    });
  });

  it("merges saved edits, cancellations, and new shifts over the seeded list", () => {
    const now = Date.parse("2026-12-30T00:00:00.000Z");
    const seeded = [event({ id: 1 }), event({ id: 2 })];
    const edited = { ...seeded[0], title: "Edited" };
    const added = event({ id: 9 });
    const expired = event({ id: 10, endsAt: "2026-10-01T12:00:00.000Z" });

    expect(mergeCalendar(seeded, [edited, added, expired], [2], now)).toEqual([edited, added]);
  });
});
