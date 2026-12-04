// Dates in the metro's own time zone (from metros.timezone), never the server's or a hard-coded one.

export function fmtIn(iso: string, tz: string, o: Intl.DateTimeFormatOptions) {
  return new Date(iso).toLocaleString("en-US", { timeZone: tz, ...o });
}

/** Offset of `tz` from UTC at a given moment, in minutes. */
function offsetMinutes(at: Date, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at).map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return (asUtc - at.getTime()) / 60000;
}

/** "2026-12-12T19:00" typed for the metro → the real instant (ISO, UTC). Handles daylight saving. */
export function localToUtcIso(local: string, tz: string) {
  const [d, t] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = (t ?? "00:00").split(":").map(Number);
  const guess = Date.UTC(y, m - 1, day, hh, mm);
  let ts = guess - offsetMinutes(new Date(guess), tz) * 60000;
  ts = guess - offsetMinutes(new Date(ts), tz) * 60000;   // second pass fixes DST edges
  return new Date(ts).toISOString();
}

/** Saturday 00:00 → Monday 00:00 of the current weekend, in the metro's time zone. */
export function isThisWeekend(iso: string, tz: string) {
  const local = (x: Date) => new Date(x.toLocaleString("en-US", { timeZone: tz }));
  const now = local(new Date());
  const d = local(new Date(iso));
  const sat = new Date(now);
  sat.setHours(0, 0, 0, 0);
  sat.setDate(now.getDate() + (now.getDay() === 0 ? -1 : 6 - now.getDay()));
  const mon = new Date(sat);
  mon.setDate(sat.getDate() + 2);
  return d >= sat && d < mon;
}

/** Midnight in the metro's time zone, `days` from today (0 = the start of today). */
export function localMidnight(tz: string, days = 0, from = new Date()) {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(from);
  const [y, m, d] = ymd.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return new Date(localToUtcIso(next.toISOString().slice(0, 10) + "T00:00", tz)).getTime();
}

/** "Next 7 days": starts before midnight seven days from today (metro time) and hasn't ended yet.
 *  On Friday, Dec 4 that is through Thursday, Dec 10; an event starting Dec 11 is "Coming up". */
export function isNext7Days(startIso: string, endIso: string | null, tz: string, now = new Date()) {
  const start = new Date(startIso).getTime(), end = endIso ? new Date(endIso).getTime() : start;
  return start < localMidnight(tz, 7, now) && end >= now.getTime();
}

/** The time line on an event, the same in Explore and Admin: the team's label, else the real clock time,
 *  "Time to be announced" for a date-only listing (stored 00:00 to 23:59), or null for a multi-day span. */
export function eventTimeText(e: { starts_at: string; ends_at: string | null; time_label?: string | null }, tz: string) {
  if (e.time_label) return e.time_label;
  const clock = (iso: string) => fmtIn(iso, tz, { hour: "2-digit", minute: "2-digit", hour12: false });
  if (clock(e.starts_at) === "00:00" && (!e.ends_at || clock(e.ends_at) === "23:59")) return "Time to be announced";
  if (e.ends_at && fmtIn(e.ends_at, tz, { day: "numeric" }) !== fmtIn(e.starts_at, tz, { day: "numeric" })) return null;
  return [e.starts_at, e.ends_at].filter(Boolean).map((x) => fmtIn(x!, tz, { hour: "numeric", minute: "2-digit" })).join(" to ");
}

/** The date line: "SAT, DEC 5", or "FRI, DEC 18 TO SUN, DEC 20" when it runs over more than one day. */
export function eventDateLine(startIso: string, endIso: string | null, tz: string) {
  const day = (iso: string) => fmtIn(iso, tz, { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
  const a = day(startIso);
  if (!endIso) return a;
  const b = day(endIso);
  return a === b ? a : `${a} TO ${b}`;
}

/** Which group an event goes in: starting in the next 7 days, already running ("On now"), or later.
 *  Something that started earlier and runs on (a light show, a month of temple observances) is "On now", so
 *  "Next 7 days" leads with the next things to go to. */
export function eventGroup(startIso: string, endIso: string | null, tz: string, now = new Date()): "week" | "now" | "later" {
  const start = new Date(startIso).getTime();
  if (start <= now.getTime() - 12 * 3_600_000 && (endIso ? new Date(endIso).getTime() : start) >= now.getTime()) return "now";
  return start < localMidnight(tz, 7, now) ? "week" : "later";
}
