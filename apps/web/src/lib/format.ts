const day = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const time = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/London",
});

/** Accepts a day ("2026-12-01") or an exact time, which is shown in UK time. */
export const formatDate = (iso: string) =>
  (iso.length === 10 ? day : time).format(new Date(iso));

export const formatNhsNumber = (digits: string) =>
  digits.replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3");

const number = new Intl.NumberFormat("en-GB", {
  // Rounding harder could show an abnormal 6.496 as 6.5, which is critical.
  maximumSignificantDigits: 5,
});

// "28 10^9/L" is easy to misread, so the multiplication sign is written out.
export const formatUnit = (unit: string) => unit.replace("10^9", "× 10⁹");

export const formatValue = (result: {
  comparator: string;
  value: number;
  unit: string;
}) => `${result.comparator}${number.format(result.value)} ${formatUnit(result.unit)}`;

export function formatRange({
  low,
  high,
}: {
  low: number | null;
  high: number | null;
}) {
  if (low === null) return `up to ${high}`;
  if (high === null) return `${low} or more`;
  return `${low} to ${high}`;
}
