"use client";

import { useState } from "react";
import Link from "next/link";
import { Sheet, ExternalIcon, useDismissed } from "@/components/ui";
import { eventWhen } from "@/lib/event-time";
import { eventIcon, eventCategory } from "@/lib/event-icon";
import type { Event } from "./ExploreClient";
import { EVENT_CATEGORIES, type EventCategory } from "@/config/app";

/** What a link is, named the same way on the card, for screen readers and in the leaving panel. */
export const LINK = {
  organizer: { label: "Organizer site", sr: "opens the organizer's own site in a new tab", going: "the organizer\u2019s page" },
  tickets: { label: "Tickets", sr: "opens the ticket seller's page in a new tab", going: "the ticket seller\u2019s page" },
  guide: { label: "Event guide", sr: "opens a local event guide in a new tab, not the organizer's page", going: "a local event guide" },
} as const;
const domainOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** Line 3 of a row: "City · Venue · Free", "City · Venue · 24 interested", or just "City · Venue".
 *  A venue that already names its city stands alone. Counts below 5 never show (rule 4). */
export function eventPlaceLine(e: Event, interest: string) {
  const v = (e.place_name ?? "").trim(), c = (e.city ?? "").trim();
  const where = !v ? [c] : !c || v.toLowerCase().includes(c.toLowerCase()) ? [v] : [c, v];
  const price = !e.price_label || e.price_label === "Tickets" ? null : e.price_label;
  return [...where, price ?? (interest || null)].filter(Boolean).join(" · ");
}

export const BookmarkIcon = ({ filled }: { filled: boolean }) => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1z" /></svg>
);

/** The event's own icon (from Ankur's set, picked by eventIcon) on its category's tinted tile (56 px on the list,
 *  larger on the event page). With `category`, `kind` is a category and the tile shows that category's icon. */
export function EventTile({ kind, title = "", icon = null, size = 56, category = false }: { kind: string; title?: string; icon?: string | null; size?: number; category?: boolean }) {
  const c = EVENT_CATEGORIES[category ? kind as EventCategory : eventCategory({ kind, title, icon })];
  const file = category ? c.icon : eventIcon({ kind, title, icon });
  return (
    <span aria-hidden="true" className={`flex flex-none items-center justify-center rounded-[16px] ${c.tile}`} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small static icon from /public */}
      <img src={`/event-icons/${file}.svg`} alt="" width={Math.round(size * 0.68)} height={Math.round(size * 0.68)} />
    </span>
  );
}

/** One event on the list (design E): icon tile, title, date, place line and a bookmark. Tapping the row opens the
 *  event page (schedule, host, organizer link); the bookmark saves it. One link per row for keyboards. */
export function EventRow({ e, tz, saved, interest, onToggle }: { e: Event; tz: string; saved: boolean; interest: string; onToggle: () => void }) {
  return (
    <article className="relative flex items-center gap-3.5 py-3 pl-3.5 pr-1.5 hover:bg-ground/60">
      <EventTile kind={e.kind} title={e.title} icon={e.icon} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h3 className="m-0 line-clamp-2 text-[15px] font-bold leading-[1.3]">
          <Link href={`/explore/e/${e.id}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-green">{e.title}</Link>
        </h3>
        <span className="truncate text-[13px] font-semibold text-green">{eventWhen(e, tz)}</span>
        <span className="truncate text-[13px] text-muted">{eventPlaceLine(e, interest)}</span>
      </div>
      <button aria-pressed={saved} aria-label={`Save ${e.title}`} onClick={onToggle}
        className={`relative z-[1] flex h-11 w-11 flex-none items-center justify-center rounded-full ${saved ? "text-green" : "text-muted"}`}>
        <BookmarkIcon filled={saved} />
      </button>
    </article>
  );
}

/** "Opening the organizer's page": shown before the first trip to an organizer's site (and from "About these
 *  events" anytime). Says where the link goes and that Nayboro isn't affiliated with the organizer. */
export function useLeavingPanel() {
  const [hidden, hide] = useDismissed("leaving-panel");
  const [target, setTarget] = useState<Event | null>(null);
  const [about, setAbout] = useState(false);
  const [dontShow, setDontShow] = useState(false);
  function onOpen(e: Event, ev: React.MouseEvent) {
    if (hidden) return;                     // they asked not to see it again: the link opens as usual
    ev.preventDefault();
    setTarget(e); setDontShow(false);
  }
  const close = () => { setTarget(null); setAbout(false); };
  const panel = (
    <Sheet open={!!target || about} onClose={close} label={target ? `Opening ${LINK[target.link_kind ?? "organizer"].going}` : "About these events"} title={target ? `Opening ${LINK[target.link_kind ?? "organizer"].going}` : "About these events"}>
      {target ? (
        <>
          <p className="m-0 text-[14px] leading-normal text-slate">
            {target.host_name} runs this event{target.link_kind === "guide" ? ". This link goes to a local event guide that lists it, not to the organizer\u2019s own page" : target.link_kind === "tickets" ? ". This link goes to the ticket seller" : ""}. Nayboro isn&apos;t affiliated with them. Check the latest times and prices before you go.
          </p>
          <span className="flex items-center gap-2 rounded-xl bg-ground px-3.5 py-3 text-[13px]">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" /></svg>
            You&apos;re going to <b>{domainOf(target.url)}</b>
          </span>
          <label className="flex min-h-11 items-center gap-3 text-[14px]">
            <input type="checkbox" checked={dontShow} onChange={(x) => setDontShow(x.target.checked)} className="h-5 w-5 accent-green" />Don&apos;t show this again
          </label>
          <a href={target.url} target="_blank" rel="noopener noreferrer" onClick={() => { if (dontShow) hide(); close(); }}
            className="flex h-12 items-center justify-center gap-2 rounded-[18px] bg-green text-[16px] font-bold text-white">Continue to {LINK[target.link_kind ?? "organizer"].label.toLowerCase()}<ExternalIcon /></a>
          <button onClick={close} className="h-11 rounded-[16px] border-2 border-line bg-surface text-[15px] font-bold">Cancel</button>
        </>
      ) : (
        <>
          <p className="m-0 text-[14px] leading-normal text-slate">Our team picks these DFW events from organizers&apos; public pages and refreshes the list every few days. Nayboro lists them; the organizers run them, and we aren&apos;t affiliated with them.</p>
          <p className="m-0 text-[14px] leading-normal text-slate">Times and prices can change: open the event&apos;s link to check before you go. Each link says where it goes: the organizer&apos;s site, a ticket seller or a local event guide.</p>
          <button onClick={close} className="h-11 rounded-[16px] bg-green text-[15px] font-bold text-white">Got it</button>
        </>
      )}
    </Sheet>
  );
  return { onOpen, openAbout: () => setAbout(true), panel };
}
