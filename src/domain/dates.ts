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

/**
 * How an hours entry reads in a list: "Today", "Yesterday", "5 days ago", then
 * a date once it is older than a fortnight.
 */
export function loggedAtLabel(iso: string): string {
  const logged = new Date(iso);
  const days = Math.floor((Date.now() - logged.getTime()) / (24 * 60 * 60 * 1000));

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
