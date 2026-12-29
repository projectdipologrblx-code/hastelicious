/**
 * Shared time conventions:
 * - Persist timestamps as UTC ISO-8601 strings or Unix milliseconds.
 * - Store member preferences as IANA time-zone names (e.g. Asia/Manila).
 * - Convert only at display boundaries; never use local display time for expiry.
 */
export function formatLocalDateTime(
  utcTimestamp: string,
  timeZone: string,
  locale = "en"
): string {
  const date = new Date(utcTimestamp);

  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid timestamp");
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone
  }).format(date);
}
