const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Column headings of the month grid, Sunday first. */
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (value: number) => `${value}`.padStart(2, "0");

/**
 * How an hours entry reads in a list: "Today", "Yesterday", "5 days ago", then
 * a date once it is older than a fortnight.
 */
export function loggedAtLabel(iso: string): string {
  const logged = new Date(iso);
  const today = new Date();
  // Calendar dates, not elapsed hours: 23:50 yesterday is still "Yesterday" at
  // 00:10 today, even though fewer than twenty-four hours have passed.
  const days = Math.round(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() -
      new Date(logged.getFullYear(), logged.getMonth(), logged.getDate()).getTime()) /
      (24 * 60 * 60 * 1000)
  );

  if (days <= 0) {
    return "Today";
  }

  if (days === 1) {
    return "Yesterday";
  }

  if (days < 14) {
    return `${days} days ago`;
  }

  return `${logged.getDate()} ${MONTHS[logged.getMonth()]}`;
}

/**
 * The day a moment falls on, as "2026-12-04" in the device's own timezone.
 * Calendar cells and events are matched by this key, so an event at 11 PM stays
 * on the day people experienced it rather than drifting to the next one.
 */
export function dateKeyOf(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The first day of the month a date falls in. */
export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** The first day of a neighbouring month, for paging the calendar. */
export function addMonths(date: Date, count: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

/** "December 2026" — the calendar's heading. */
export function monthLabel(date: Date): string {
  return `${FULL_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

/** "Today", "Tomorrow", or "Sat, Nov 14" for the day an agenda is showing. */
export function dayHeading(key: string): string {
  const today = dateKeyOf(new Date());
  // The next local calendar date, not "twenty-four hours from now": across a
  // DST change those are different days.
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = dateKeyOf(tomorrowDate);

  if (key === today) {
    return "Today";
  }

  if (key === tomorrow) {
    return "Tomorrow";
  }

  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  if (Number.isNaN(date.getTime())) {
    return key;
  }

  return `${WEEKDAY_SHORT[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/** "SAT" — the weekday an event starts, for the calendar's date chip. */
export function weekdayShortLabel(iso: string): string {
  return WEEKDAY_SHORT[new Date(iso).getDay()].toUpperCase();
}

/** "7" — the day of the month an event starts, for the date chip. */
export function dayOfMonthLabel(iso: string): string {
  return `${new Date(iso).getDate()}`;
}

/** "2026-12-04" plus an hour and minute, as the ISO timestamp the store keeps. */
export function combineDateAndTime(key: string, hour: number, minute: number): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).toISOString();
}

/**
 * Reads a time typed by hand: "7:00 PM", "7pm", "19:00" and "9" all work.
 * Returns null for anything that is not a time, so a form can keep its button
 * disabled instead of storing a guess.
 */
export function parseTimeInput(input: string): { hour: number; minute: number } | null {
  const match = input.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);

  if (!match) {
    return null;
  }

  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();

  if (minute > 59) {
    return null;
  }

  if (meridiem) {
    if (hour < 1 || hour > 12) {
      return null;
    }

    hour = (hour % 12) + (meridiem === "pm" ? 12 : 0);
  }

  if (hour > 23) {
    return null;
  }

  return { hour, minute };
}

function clockParts(iso: string) {
  const date = new Date(iso);
  const hours = date.getHours();

  return {
    hour: hours % 12 === 0 ? 12 : hours % 12,
    minute: date.getMinutes(),
    meridiem: hours >= 12 ? "PM" : "AM",
  };
}

/** Just the start time: "7:00 AM". */
export function clockLabel(iso: string): string {
  const time = clockParts(iso);
  return `${time.hour}:${pad(time.minute)} ${time.meridiem}`;
}

/** "7:00 – 10:00 AM", dropping the repeated meridiem. */
export function timeRangeLabel(startsAt: string, endsAt: string): string {
  const start = clockParts(startsAt);
  const end = clockParts(endsAt);
  const startText =
    start.meridiem === end.meridiem
      ? `${start.hour}:${pad(start.minute)}`
      : `${start.hour}:${pad(start.minute)} ${start.meridiem}`;

  return `${startText} – ${end.hour}:${pad(end.minute)} ${end.meridiem}`;
}

/** How an event reads anywhere a list wants one line: "Sat, Nov 14 · 7:00 – 10:00 AM". */
export function eventWhenLabel(startsAt: string, endsAt: string): string {
  const date = new Date(startsAt);
  return `${WEEKDAY_SHORT[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()} · ${timeRangeLabel(
    startsAt,
    endsAt
  )}`;
}
