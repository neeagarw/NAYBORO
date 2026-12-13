// Event dates and groups for the Events tab (design handoff, Dec 13). All in the metro's own time zone.
// Sentence case, never ALL CAPS; ":00" dropped on whole hours; the year only when the event is more than
// 3 months out (or in the past year).

import { fmtIn } from "./time";

type Ev = { starts_at: string; ends_at: string | null; time_label?: string | null };

const ymd = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
/** A calendar day as a whole number (days since 1970-01-01), so "tomorrow" is just +1. */
const dayNum = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86_400_000;
const numDate = (n: number) => new Date(n * 86_400_000);
const clock = (iso: string, tz: string) => fmtIn(iso, tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "8 PM", "7:30 PM", "12 PM". */
export function timeWord(iso: string, tz: string) {
  return fmtIn(iso, tz, { hour: "numeric", minute: "2-digit" }).replace(/\s/gu, " ").replace(/:00(?= )/, "");
}

/** Listed without a time (stored 00:00 to 23:59, or 00:00 with no end). */
export const isDateOnly = (e: Ev, tz: string) => clock(e.starts_at, tz) === "00:00" && (!e.ends_at || clock(e.ends_at, tz) === "23:59");
export const isMultiDay = (e: Ev, tz: string) => !!e.ends_at && ymd(e.ends_at, tz) !== ymd(e.starts_at, tz);

/** Months from this month to the event's month (0 = this month). */
const monthsAway = (iso: string, tz: string, now: Date) => {
  const d = ymd(iso, tz), n = ymd(now.toISOString(), tz);
  return (+d.slice(0, 4) * 12 + +d.slice(5, 7)) - (+n.slice(0, 4) * 12 + +n.slice(5, 7));
};
/** The year shows only when it isn't this month or the next 3 (or it's from long ago). */
const needsYear = (iso: string, tz: string, now: Date) => { const m = monthsAway(iso, tz, now); return m > 3 || m < -9; };

/** "Fri, Dec 18", or "Fri, Jun 4, 2027" when it is more than 3 months away. */
export function dayLabel(iso: string, tz: string, now = new Date()) {
  return fmtIn(iso, tz, { weekday: "short", month: "short", day: "numeric", ...(needsYear(iso, tz, now) ? { year: "numeric" } : {}) });
}

/** The team's time note, unless it only says there is no time yet ("Time to be announced", "TBA"). */
const timeNote = (e: Ev) => (e.time_label && !/announced|\bTB[AD]\b/i.test(e.time_label) ? e.time_label : null);

/** The one-line date on a list row:
 *  "Sat, Dec 19 · 12 PM" · "Fri, Dec 18 to Sun, Dec 20" · "Fri, Dec 18 to Sat, Dec 19 · 8 PM" · "Sun, Dec 20". */
export function eventWhen(e: Ev, tz: string, now = new Date()) {
  const a = dayLabel(e.starts_at, tz, now);
  const dateOnly = isDateOnly(e, tz);
  if (isMultiDay(e, tz)) {
    const span = `${a} to ${dayLabel(e.ends_at!, tz, now)}`;
    const time = timeNote(e) ?? (dateOnly ? null : timeWord(e.starts_at, tz));
    return time ? `${span} · ${time}` : span;
  }
  const time = timeNote(e) ?? (dateOnly || e.time_label ? null : timeWord(e.starts_at, tz));
  return time ? `${a} · ${time}` : a;
}

/** The full schedule on the event page: the date (or span) and the time ("6 PM to 10 PM", the team's note, or
 *  "Time to be announced"). */
export function eventSchedule(e: Ev, tz: string, now = new Date()) {
  const date = isMultiDay(e, tz) ? `${dayLabel(e.starts_at, tz, now)} to ${dayLabel(e.ends_at!, tz, now)}` : dayLabel(e.starts_at, tz, now);
  const time = e.time_label || (isDateOnly(e, tz) ? "Time to be announced"
    : [timeWord(e.starts_at, tz), e.ends_at && clock(e.ends_at, tz) !== "23:59" ? timeWord(e.ends_at, tz) : null].filter(Boolean).join(" to "));
  return { date, time };
}

/** "Dec 18 to 20", "Dec 28 to Jan 3". */
function rangeText(a: number, b: number) {
  const f = (n: number, o: Intl.DateTimeFormatOptions) => numDate(n).toLocaleString("en-US", { timeZone: "UTC", ...o });
  if (a === b) return f(a, { month: "short", day: "numeric" });
  return f(a, { month: "short" }) === f(b, { month: "short" }) ? `${f(a, { month: "short", day: "numeric" })} to ${f(b, { day: "numeric" })}`
    : `${f(a, { month: "short", day: "numeric" })} to ${f(b, { month: "short", day: "numeric" })}`;
}

/** Today, the coming weekend (Fri to Sun) and next week (Mon to Sun), as day numbers. On a Sunday "this weekend"
 *  is the next one (Sunday itself is "Today"); on a Saturday it is the one we're in. */
export function calendar(tz: string, now = new Date()) {
  const today = dayNum(ymd(now.toISOString(), tz));
  const dow = numDate(today).getUTCDay();                       // 0 Sunday … 6 Saturday
  const wkStart = dow === 6 ? today - 1 : dow === 0 ? today + 5 : today + (5 - dow);
  const wkEnd = wkStart + 2;
  return { today, wkStart, wkEnd, nextStart: wkEnd + 1, nextEnd: wkEnd + 7 };
}

/** Does it run on any day of the coming weekend? (the "This weekend" chip) */
export function isThisWeekendEvent(e: Ev, tz: string, now = new Date()) {
  const c = calendar(tz, now);
  const s = dayNum(ymd(e.starts_at, tz)), end = e.ends_at ? dayNum(ymd(e.ends_at, tz)) : s;
  return s <= c.wkEnd && end >= Math.max(c.wkStart, c.today);
}

export type EventGroup = { key: string; label: string; range: string | null };

/** The header an event sits under: where it starts. Something that started before today and still runs is
 *  "On now"; then Today, Tomorrow, This week, This weekend, Next week, then month names. */
export function eventGroupOf(e: Ev, tz: string, now = new Date()): EventGroup {
  const c = calendar(tz, now);
  const s = dayNum(ymd(e.starts_at, tz));
  if (s < c.today) return { key: "now", label: "On now", range: null };
  if (s === c.today) return { key: "today", label: "Today", range: null };
  if (s === c.today + 1) return { key: "tomorrow", label: "Tomorrow", range: null };
  if (s >= c.wkStart && s <= c.wkEnd) return { key: "weekend", label: "This weekend", range: rangeText(Math.max(c.wkStart, c.today + 2), c.wkEnd) };
  if (s < c.wkStart) return { key: "week", label: "This week", range: rangeText(c.today + 2, c.wkStart - 1) };
  if (s <= c.nextEnd) return { key: "next", label: "Next week", range: rangeText(c.nextStart, c.nextEnd) };
  const m = ymd(e.starts_at, tz).slice(0, 7);
  return { key: m, label: numDate(s).toLocaleString("en-US", { timeZone: "UTC", month: "long", ...(needsYear(e.starts_at, tz, now) ? { year: "numeric" } : {}) }), range: null };
}
