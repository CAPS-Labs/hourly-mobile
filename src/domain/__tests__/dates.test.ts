import {
  addMonths,
  clockLabel,
  combineDateAndTime,
  dateKeyOf,
  dayHeading,
  dayOfMonthLabel,
  eventWhenLabel,
  isSameMonth,
  loggedAtLabel,
  monthLabel,
  parseTimeInput,
  startOfMonth,
  timeRangeLabel,
  weekdayShortLabel,
} from "../dates";

describe("dates helpers", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 30, 12, 0, 0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("formats how long ago hours were logged", () => {
    expect(loggedAtLabel(new Date(2026, 11, 30, 9, 0, 0).toISOString())).toBe("Today");
    expect(loggedAtLabel(new Date(2026, 11, 29, 23, 50, 0).toISOString())).toBe("Yesterday");
    expect(loggedAtLabel(new Date(2026, 11, 25, 9, 0, 0).toISOString())).toBe("5 days ago");
    expect(loggedAtLabel(new Date(2026, 11, 1, 9, 0, 0).toISOString())).toBe("1 Dec");
  });

  it("builds local date keys and month helpers", () => {
    const date = new Date(2026, 11, 4, 23, 30, 0);

    expect(dateKeyOf(date)).toBe("2026-12-04");
    expect(startOfMonth(date)).toEqual(new Date(2026, 11, 1));
    expect(addMonths(date, 1)).toEqual(new Date(2027, 0, 1));
    expect(monthLabel(date)).toBe("December 2026");
    expect(isSameMonth(date, new Date(2026, 11, 31))).toBe(true);
    expect(isSameMonth(date, new Date(2027, 0, 1))).toBe(false);
  });

  it("labels day headings and event date pieces", () => {
    expect(dayHeading("2026-12-30")).toBe("Today");
    expect(dayHeading("2026-12-31")).toBe("Tomorrow");
    expect(dayHeading("2026-12-05")).toBe("Sat, Dec 5");
    const event = new Date(2026, 11, 5, 19, 0, 0).toISOString();
    expect(weekdayShortLabel(event)).toBe("SAT");
    expect(dayOfMonthLabel(event)).toBe("5");
  });

  it("parses typed times and rejects invalid ones", () => {
    expect(parseTimeInput("7pm")).toEqual({ hour: 19, minute: 0 });
    expect(parseTimeInput("12am")).toEqual({ hour: 0, minute: 0 });
    expect(parseTimeInput("12pm")).toEqual({ hour: 12, minute: 0 });
    expect(parseTimeInput("19:30")).toEqual({ hour: 19, minute: 30 });
    expect(parseTimeInput("9")).toEqual({ hour: 9, minute: 0 });
    expect(parseTimeInput("13pm")).toBeNull();
    expect(parseTimeInput("24:00")).toBeNull();
    expect(parseTimeInput("7:60")).toBeNull();
    expect(parseTimeInput("not a time")).toBeNull();
  });

  it("formats clock labels, ranges, and combined timestamps", () => {
    const evening = new Date(2026, 11, 5, 19, 5, 0).toISOString();
    const start = new Date(2026, 11, 5, 19, 0, 0).toISOString();
    const sameMeridiemEnd = new Date(2026, 11, 5, 22, 0, 0).toISOString();
    const lateStart = new Date(2026, 11, 5, 23, 0, 0).toISOString();
    const nextDayEnd = new Date(2026, 11, 6, 1, 0, 0).toISOString();

    expect(clockLabel(evening)).toBe("7:05 PM");
    expect(timeRangeLabel(start, sameMeridiemEnd)).toBe("7:00 – 10:00 PM");
    expect(timeRangeLabel(lateStart, nextDayEnd)).toBe("11:00 PM – 1:00 AM");
    expect(eventWhenLabel(start, sameMeridiemEnd)).toBe("Sat, Dec 5 · 7:00 – 10:00 PM");
    expect(combineDateAndTime("2026-12-04", 19, 30)).toBe(
      new Date(2026, 11, 4, 19, 30, 0, 0).toISOString()
    );
  });
});
