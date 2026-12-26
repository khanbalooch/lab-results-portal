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
