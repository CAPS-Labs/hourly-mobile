import { dateKeyOf } from "./dates";
import type { GoalPeriod, HourEntry } from "../types/models";

/** The organization's default yearly requirement, in hours. */
export const DEFAULT_REQUIRED_HOURS = 30;

/** Days before the deadline when pace hints turn into a calm warning. */
export const NEAR_DEADLINE_DAYS = 45;

/** Days before the deadline when the admin sees the year-end summary. */
export const YEAR_END_WINDOW_DAYS = 60;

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

export type GoalPeriodStatus = "upcoming" | "active" | "ended";

export type GoalProgress = {
  /** Approved hours inside the period. */
  hours: number;
  requiredHours: number;
  /** Hours still needed, never negative. */
  remaining: number;
  shortfall: number;
  /** Progress as a fraction from 0 to 1. */
  fraction: number;
  met: boolean;
  short: boolean;
  status: GoalPeriodStatus;
  /** Days from today to the period end; zero once it has ended. */
  daysLeft: number;
};

export type GoalInput = {
  requiredHours: number;
  startDate: string;
  endDate: string;
};

export type PaceHint = {
  text: string;
  warning: boolean;
};

/**
 * A number without trailing zeros, for hours in copy. Keeps two decimals so a
 * fractional requirement such as 30.01 never reads as a met goal of 30, and a
 * small shortfall never reads as "0 hrs short".
 */
export function formatHours(value: number): string {
  const rounded = Math.round(value * 100) / 100;

  if (rounded === 0 && value > 0) {
    return "<0.01";
  }

  return Number.isInteger(rounded) ? `${rounded}` : `${rounded}`;
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return false;
  }

  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/** "Jun 15, 2027" for a YYYY-MM-DD key. */
export function formatGoalDate(key: string): string {
  const [year, month, day] = key.split("-").map(Number);

  if (!year || !month || !day) {
    return key;
  }

  return `${MONTHS[month - 1] ?? ""} ${day}, ${year}`;
}

/** "30 hrs by Jun 15, 2027" — the plain deadline the owner asked for. */
export function formatGoalDeadline(period: GoalPeriod): string {
  return `${formatHours(period.requiredHours)} hrs by ${formatGoalDate(period.endDate)}`;
}

/** Whole days from one date key to another, counted on calendar days. */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  const from = Date.UTC(fy, fm - 1, fd);
  const to = Date.UTC(ty, tm - 1, td);
  return Math.round((to - from) / (24 * 60 * 60 * 1000));
}

/** Today's local calendar date as YYYY-MM-DD. */
export function todayKey(now: Date = new Date()): string {
  return dateKeyOf(now);
}

export function periodStatus(
  period: GoalPeriod,
  today: string = todayKey()
): GoalPeriodStatus {
  if (today < period.startDate) {
    return "upcoming";
  }

  if (today > period.endDate) {
    return "ended";
  }

  return "active";
}

/** The default period: this calendar year, Jan 1 to Dec 31, 30 hours. */
export function calendarYearPeriod(year: number): GoalPeriod {
  return {
    id: `goal-${year}`,
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
    requiredHours: DEFAULT_REQUIRED_HOURS,
  };
}

/**
 * Pending or denied hours never count toward the goal. Entries created before
 * approval status existed carry no status and were accepted as approved.
 */
export function isApprovedEntry(entry: HourEntry): boolean {
  return entry.status === undefined || entry.status === "approved";
}

/** Approved hours one member logged inside a period, inclusive of both dates. */
export function approvedHoursInPeriod(
  entries: HourEntry[],
  userId: string,
  period: GoalPeriod
): number {
  return entries.reduce((sum, entry) => {
    if (entry.userId !== userId || !isApprovedEntry(entry)) {
      return sum;
    }

    const key = dateKeyOf(entry.createdAt);

    if (key < period.startDate || key > period.endDate) {
      return sum;
    }

    return sum + entry.hours;
  }, 0);
}

export function goalProgress(
  entries: HourEntry[],
  userId: string,
  period: GoalPeriod,
  now: Date = new Date()
): GoalProgress {
  const today = dateKeyOf(now);
  const hours = approvedHoursInPeriod(entries, userId, period);
  const requiredHours = period.requiredHours;
  const status = periodStatus(period, today);
  const remaining = Math.max(0, requiredHours - hours);
  const met = hours >= requiredHours && requiredHours > 0;
  const fraction =
    requiredHours > 0 ? Math.max(0, Math.min(1, hours / requiredHours)) : 0;
  const daysLeft = Math.max(0, daysBetweenKeys(today, period.endDate));

  return {
    hours,
    requiredHours,
    remaining,
    shortfall: remaining,
    fraction,
    met,
    short: !met,
    status,
    daysLeft,
  };
}

/**
 * A friendly pace hint for an active goal. It turns into a calm warning only
 * when the deadline is close and the member is still short.
 */
export function goalPaceHint(
  progress: GoalProgress,
  period: GoalPeriod,
  now: Date = new Date()
): PaceHint {
  if (progress.met) {
    return {
      text:
        progress.status === "ended"
          ? "Goal met before this period ended."
          : "Goal met for this period.",
      warning: false,
    };
  }

  if (progress.status === "upcoming") {
    return {
      text: `This goal period starts ${formatGoalDate(period.startDate)}.`,
      warning: false,
    };
  }

  if (progress.status === "ended") {
    return {
      text: `This period ended ${formatGoalDate(period.endDate)} · ${formatHours(
        progress.shortfall
      )} hrs short.`,
      warning: true,
    };
  }

  if (progress.daysLeft <= NEAR_DEADLINE_DAYS) {
    return {
      text: `${formatHours(progress.remaining)} hrs to go with ${progress.daysLeft} ${
        progress.daysLeft === 1 ? "day" : "days"
      } left.`,
      warning: true,
    };
  }

  const monthsLeft = Math.max(1, progress.daysLeft / 30.44);
  const perMonth = progress.remaining / monthsLeft;
  const rounded =
    perMonth <= 1
      ? Math.max(0.5, Math.ceil(perMonth * 2) / 2)
      : Math.ceil(perMonth);

  return {
    text: `about ${formatHours(rounded)} ${rounded === 1 ? "hr" : "hrs"} a month to stay on track`,
    warning: false,
  };
}

/** Whether a member is close enough to the goal for the year-end summary. */
export function isCloseToGoal(progress: GoalProgress): boolean {
  if (progress.met) {
    return false;
  }

  const closeBand = Math.max(3, progress.requiredHours * 0.2);
  return progress.shortfall <= closeBand;
}

/** "24/30" for the small admin roster chip. */
export function goalChipLabel(progress: GoalProgress): string {
  return `${formatHours(progress.hours)}/${formatHours(progress.requiredHours)}`;
}

/** Calendar months the period touches, oldest first, as YYYY-MM keys. */
export function periodMonths(period: GoalPeriod): string[] {
  const [startYear, startMonth] = period.startDate.split("-").map(Number);
  const [endYear, endMonth] = period.endDate.split("-").map(Number);
  const months: string[] = [];

  if (!startYear || !startMonth || !endYear || !endMonth) {
    return months;
  }

  let year = startYear;
  let month = startMonth;

  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;

    if (month > 12) {
      month = 1;
      year += 1;
    }

    // A guard for bad data: never loop further than 30 years.
    if (months.length > 360) {
      break;
    }
  }

  return months;
}

/** Approved hours per calendar month inside the period, keyed by YYYY-MM. */
export function approvedHoursByMonth(
  entries: HourEntry[],
  userId: string,
  period: GoalPeriod
): Record<string, number> {
  const totals: Record<string, number> = {};

  entries.forEach((entry) => {
    if (entry.userId !== userId || !isApprovedEntry(entry)) {
      return;
    }

    const key = dateKeyOf(entry.createdAt);

    if (key < period.startDate || key > period.endDate) {
      return;
    }

    const month = key.slice(0, 7);
    totals[month] = (totals[month] ?? 0) + entry.hours;
  });

  return totals;
}

/** How much of the period has passed: 0 before it starts, 1 once it ends. */
export function periodElapsedFraction(
  period: GoalPeriod,
  now: Date = new Date()
): number {
  const today = dateKeyOf(now);

  if (today <= period.startDate) {
    return 0;
  }

  if (today >= period.endDate) {
    return 1;
  }

  const total = daysBetweenKeys(period.startDate, period.endDate);

  if (total <= 0) {
    return 1;
  }

  return Math.min(1, Math.max(0, daysBetweenKeys(period.startDate, today) / total));
}

/** The first letter of a month for tight chart axes, e.g. "S" for 2026-09. */
export function monthInitialLabel(monthKey: string): string {
  const month = Number(monthKey.slice(5, 7));
  return MONTHS[(month - 1) % 12]?.slice(0, 1) ?? "";
}

/** Validates the admin form. Returns a message, or null when it is good. */
export function validateGoalInput(input: {
  requiredHours: string;
  startDate: string;
  endDate: string;
}): string | null {
  const hoursText = input.requiredHours.trim();
  const hours = Number(hoursText);

  if (!hoursText || !Number.isFinite(hours) || hours <= 0) {
    return "Required hours must be a positive number.";
  }

  const startDate = input.startDate.trim();
  const endDate = input.endDate.trim();

  if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) {
    return "Enter both dates as YYYY-MM-DD.";
  }

  if (endDate <= startDate) {
    return "End date must be after the start date.";
  }

  return null;
}

/** Hours per full month for the pace hint, exposed for tests and summaries. */
export function monthsBetweenInclusive(fromKey: string, toKey: string): number {
  return Math.max(1, daysBetweenKeys(fromKey, toKey) / 30.44);
}

/** A compact date range: "Sep 15, 2026 – Jun 15, 2027". */
export function formatPeriodRange(period: GoalPeriod): string {
  return `${formatGoalDate(period.startDate)} – ${formatGoalDate(period.endDate)}`;
}

/**
 * The window during which an admin sees the year-end summary: the last two
 * months of an active period, or the period after it has ended.
 */
export function isYearEndWindow(progress: GoalProgress): boolean {
  if (progress.status === "ended") {
    return true;
  }

  return progress.status === "active" && progress.daysLeft <= YEAR_END_WINDOW_DAYS;
}
