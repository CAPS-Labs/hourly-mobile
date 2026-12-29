import { goalPeriodFor, shortfallHours } from "./goal";
import type { GoalPeriod } from "./goal";

/** The hour and minute a member picked for reminders, in local time. */
export type ReminderTime = {
  /** 0 to 23. */
  hour: number;
  /** 0 to 59. */
  minute: number;
};

export type ReminderKind = "weekly" | "final";

/**
 * One local notification to schedule: a weekly nudge while the member is
 * behind, plus a last one a few days before the period ends. Dates are local
 * so the chosen time of day means the same thing on the phone.
 */
export type PlannedReminder = {
  kind: ReminderKind;
  date: Date;
  title: string;
  body: string;
};

/** The last reminder goes out this many days before the period end date. */
export const FINAL_REMINDER_DAYS_BEFORE = 5;

/** Weekly reminders land on Sunday, local time. */
const WEEKLY_DAY = 0;

const DAY_MS = 24 * 60 * 60 * 1000;

const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];

function numberWord(value: number): string {
  return value >= 0 && value < NUMBER_WORDS.length ? NUMBER_WORDS[value] : `${value}`;
}

/** "6" or "2.5" — hours as people write them. */
export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded}`;
}

/** "6 hours", "1 hour", "2.5 hours". */
export function hoursPhrase(hours: number): string {
  const label = formatHours(hours);
  return `${label} ${Math.abs(hours) === 1 ? "hour" : "hours"}`;
}

/** A quiet way to say how much time is left: "two weeks left". */
export function timeLeftPhrase(daysLeft: number): string {
  if (daysLeft <= 6) {
    return "a few days left";
  }

  if (daysLeft <= 10) {
    return "about a week left";
  }

  if (daysLeft <= 20) {
    return `${numberWord(Math.round(daysLeft / 7))} weeks left`;
  }

  if (daysLeft <= 45) {
    return "about a month left";
  }

  if (daysLeft <= 90) {
    return "a couple of months left";
  }

  return "plenty of time left";
}

/** Whole calendar days from one moment to the end of the period, rounded up. */
function daysUntilEnd(from: Date, period: GoalPeriod): number {
  const endDay = new Date(
    period.endsAt.getFullYear(),
    period.endsAt.getMonth(),
    period.endsAt.getDate()
  ).getTime();
  const fromDay = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  return Math.max(0, Math.ceil((endDay - fromDay) / DAY_MS));
}

function atTime(day: Date, time: ReminderTime): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.hour, time.minute, 0, 0);
}

/**
 * The reminders to schedule right now for one member. Returns no reminders
 * when the period is closed, when the goal is already met, or when the chosen
 * time has already passed on the last day. Nothing is ever dated after the
 * period ends.
 */
export function planHourReminders(params: {
  now: Date;
  hours: number;
  goalHours: number;
  time: ReminderTime;
}): PlannedReminder[] {
  const { now, hours, goalHours, time } = params;
  const period = goalPeriodFor(now);

  if (!period) {
    return [];
  }

  const shortfall = shortfallHours(hours, goalHours);

  if (shortfall <= 0) {
    return [];
  }

  const reminders: PlannedReminder[] = [];
  const endDate = period.endsAt;
  // The end date the member sees: June 15. The chosen time on that day is the
  // last moment a reminder can go out, and the period still ends after it.
  const lastDay = atTime(endDate, { hour: 23, minute: 59 });
  const finalTarget = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - FINAL_REMINDER_DAYS_BEFORE);
  const finalDate = atTime(finalTarget, time);

  const hoursLabel = hoursPhrase(shortfall);
  const title = "Log your hours";

  // The reminder a few days before the end. If that day has passed but the
  // period is still open, it goes out at the next chosen time before the end.
  let finalAt: Date | null = null;

  if (finalDate.getTime() > now.getTime()) {
    finalAt = finalDate;
  } else if (now.getTime() <= lastDay.getTime()) {
    finalAt = atTime(now, time);
    if (finalAt.getTime() <= now.getTime()) {
      finalAt = new Date(finalAt.getTime() + DAY_MS);
    }
    if (finalAt.getTime() > endDate.getTime()) {
      finalAt = null;
    }
  }

  if (finalAt) {
    const daysLeft = daysUntilEnd(finalAt, period);
    reminders.push({
      kind: "final",
      date: finalAt,
      title,
      body: `You are ${hoursLabel} short with ${timeLeftPhrase(daysLeft)}.`,
    });
  }

  // Weekly reminders while the member is behind, up to the few-days-before
  // reminder so the two never pile up near the end.
  const weeklyCutoff = finalAt ? finalAt.getTime() : endDate.getTime();
  const firstWeekly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysUntilWeekly = (WEEKLY_DAY - firstWeekly.getDay() + 7) % 7;
  firstWeekly.setDate(firstWeekly.getDate() + daysUntilWeekly);
  let weekly = atTime(firstWeekly, time);

  if (weekly.getTime() <= now.getTime()) {
    weekly = new Date(weekly.getTime() + 7 * DAY_MS);
  }

  const MAX_WEEKLY_REMINDERS = 40;

  for (
    let count = 0;
    count < MAX_WEEKLY_REMINDERS &&
    weekly.getTime() > now.getTime() &&
    weekly.getTime() < weeklyCutoff &&
    weekly.getTime() <= endDate.getTime();
    count += 1
  ) {
    const daysLeft = daysUntilEnd(weekly, period);
    const weeksLeft = Math.max(1, Math.round(daysLeft / 7));
    const phrase =
      daysLeft <= 20 ? timeLeftPhrase(daysLeft) : `${numberWord(weeksLeft)} weeks left`;
    reminders.push({
      kind: "weekly",
      date: new Date(weekly.getTime()),
      title,
      body: `You are ${hoursLabel} short with ${phrase}. Log hours in Hourly when you can.`,
    });
    weekly = new Date(weekly.getTime() + 7 * DAY_MS);
  }

  return reminders.sort((a, b) => a.date.getTime() - b.date.getTime());
}
