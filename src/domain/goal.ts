/**
 * The yearly hours goal every member works toward. The period runs from
 * mid-September to mid-June; the organization's admin can change the hours in
 * Roster > Year goal. Pure rules only: screens and reminders read from here.
 */
export const DEFAULT_YEARLY_GOAL_HOURS = 30;

/** September 15, local time. Months are zero-based like Date. */
const PERIOD_START_MONTH = 8;
const PERIOD_START_DAY = 15;

/** June 15, local time. */
const PERIOD_END_MONTH = 5;
const PERIOD_END_DAY = 15;

export type GoalPeriod = {
  /** Midnight local time on September 15. */
  startsAt: Date;
  /** The last moment of June 15, local time. */
  endsAt: Date;
};

const startOfDay = (year: number, month: number, day: number) =>
  new Date(year, month, day, 0, 0, 0, 0);

const endOfDay = (year: number, month: number, day: number) =>
  new Date(year, month, day, 23, 59, 59, 999);

/**
 * The period a moment falls in, or null during the summer break between June
 * 16 and September 14. There is no goal to chase and no reminder to send then.
 */
export function goalPeriodFor(now: Date): GoalPeriod | null {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  // September 15 through December 31: the period started this year and ends
  // next June.
  if (month > PERIOD_START_MONTH || (month === PERIOD_START_MONTH && day >= PERIOD_START_DAY)) {
    return {
      startsAt: startOfDay(year, PERIOD_START_MONTH, PERIOD_START_DAY),
      endsAt: endOfDay(year + 1, PERIOD_END_MONTH, PERIOD_END_DAY),
    };
  }

  // January 1 through June 15: the period started last September and ends now.
  if (month < PERIOD_END_MONTH || (month === PERIOD_END_MONTH && day <= PERIOD_END_DAY)) {
    return {
      startsAt: startOfDay(year - 1, PERIOD_START_MONTH, PERIOD_START_DAY),
      endsAt: endOfDay(year, PERIOD_END_MONTH, PERIOD_END_DAY),
    };
  }

  return null;
}

/** Hours still needed to reach the goal. Zero once the goal is met. */
export function shortfallHours(hoursLogged: number, goalHours: number): number {
  if (!Number.isFinite(hoursLogged) || !Number.isFinite(goalHours)) {
    return 0;
  }

  return Math.max(0, goalHours - hoursLogged);
}

/** True while the member is short of the goal and the period is still open. */
export function isShortOnGoal(hoursLogged: number, goalHours: number, now: Date): boolean {
  return goalPeriodFor(now) !== null && shortfallHours(hoursLogged, goalHours) > 0;
}
