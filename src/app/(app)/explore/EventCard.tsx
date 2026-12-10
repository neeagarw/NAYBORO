"use client";

import { useState } from "react";
import { Sheet, Tag, ClockIcon, PinIcon, ExternalIcon, useDismissed } from "@/components/ui";
import { eventDateLine, eventTimeText } from "@/lib/time";
import type { Event } from "./ExploreClient";
import { KIND_ICON } from "@/config/app";

/** What a link is, named the same way on the card, for screen readers and in the leaving panel. */
export const LINK = {
  organizer: { label: "Organizer site", sr: "opens the organizer's own site in a new tab", going: "the organizer\u2019s page" },
  tickets: { label: "Tickets", sr: "opens the ticket seller's page in a new tab", going: "the ticket seller\u2019s page" },
  guide: { label: "Event guide", sr: "opens a local event guide in a new tab, not the organizer's page", going: "a local event guide" },
} as const;
const domainOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** One event: Nayboro's own category icon, the date line, time, place, price and kind, a link named by where it
 *  goes (Organizer site, Tickets, Event guide), and interest. Links go out (we list, we don't host). */
export function EventCard({ e, tz, on, interestLine, onToggle, onOpen }: {
  e: Event; tz: string; on: boolean; interestLine: string; onToggle: () => void; onOpen: (e: Event, ev: React.MouseEvent) => void;
}) {
  const time = eventTimeText(e, tz);
  // The city once: "Addison" not "Addison, Addison"; a venue that already names its city stands alone.
  const v = (e.place_name ?? "").trim(), c = (e.city ?? "").trim();
  const place = !v ? c : !c || v.toLowerCase().includes(c.toLowerCase()) ? v : `${v}, ${c}`;
  // The price as plain words after the place ("Free entry", "$15", "From $40"); a green "Free" pill read like a
  // filter (design feedback, Dec 10). "Tickets" alone says nothing: the link below already does.
  const price = !e.price_label || e.price_label === "Tickets" ? null : e.price_label === "Free" ? "Free entry" : e.price_label;
  const link = LINK[e.link_kind ?? "organizer"];
  // "Hosted by" only when it adds something (a temple hosting at its own temple says nothing new).
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const host = norm(e.host_name), venue = norm(e.place_name ?? "");
  const showHost = !!host && !(venue && (venue.includes(host) || host.includes(venue)));
  const when = [eventDateLine(e.starts_at, e.ends_at, tz), time || "times on the event site"].join(" · ");
  // PRD: tapping an event opens the organizer's page. The card's one link stretches over the whole card, so a tap
  // anywhere opens it while keyboards and screen readers meet a single link; "I'm interested" sits above it.
  return (
    <article className="relative flex flex-col gap-2.5 rounded-[22px] border border-line-soft bg-surface p-4 hover:border-line">
      <div className="flex gap-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon from /public */}
        <img src={`/event-icons/${e.icon ?? KIND_ICON[e.kind] ?? "nayboro-icon-gathering"}.png`} alt="" width={52} height={52} className="h-[52px] w-[52px] flex-none rounded-[14px] bg-green-tint" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {/* Title first and strongest; then one date-and-time line; then where; price always first in the tags. */}
          <h3 className="m-0 text-[17px] font-extrabold leading-[1.3]">
            {e.title}
          </h3>
          <span className="flex items-start gap-1.5 text-[14px] font-semibold text-green"><span className="mt-0.5 flex-none"><ClockIcon /></span>{when}</span>
          {(place || price) && <span className="flex items-start gap-1.5 text-[14px] text-muted"><span className="mt-0.5 flex-none"><PinIcon size={15} /></span><span>{[place, price].filter(Boolean).join(" · ")}</span></span>}
          {showHost && <span className="text-[13px] text-muted">Hosted by {e.host_name}</span>}
          <span className="flex flex-wrap items-center gap-1.5 pt-1">
            {/* A price only when we know one ("Free", "$25", "From $40"); "Tickets" alone is already the link below. */}
            <Tag tone="blue">{e.kind}</Tag>
          </span>
        </div>
      </div>
      {/* Only a real count (5+, rule 4) gets a line; otherwise the row stays clean. */}
      {interestLine && <span className="text-[13px] font-semibold text-slate">{interestLine}</span>}
      <div className="flex items-center justify-between gap-3">
        <button aria-pressed={on} onClick={onToggle} style={{ position: "relative", zIndex: 1 }}
          className={`flex h-11 flex-none items-center justify-center rounded-[14px] border-2 border-green px-4 text-[15px] font-bold ${on ? "bg-green text-white" : "bg-surface text-green"}`}>{on ? "Interested" : "I'm interested"}</button>
        <a href={e.url} target="_blank" rel="noopener noreferrer" onClick={(ev) => onOpen(e, ev)}
          className="inline-flex min-h-11 flex-none items-center gap-1 text-[14px] font-bold text-green after:absolute after:inset-0 after:rounded-[22px] after:content-[''] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-green">{link.label}<ExternalIcon /><span className="sr-only"> ({link.sr})</span></a>
      </div>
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
          <p className="m-0 text-[15px] leading-normal text-slate">
            {target.host_name} runs this event{target.link_kind === "guide" ? ". This link goes to a local event guide that lists it, not to the organizer\u2019s own page" : target.link_kind === "tickets" ? ". This link goes to the ticket seller" : ""}. Nayboro isn&apos;t affiliated with them. Check the latest times and prices before you go.
          </p>
          <span className="flex items-center gap-2 rounded-xl bg-ground px-3.5 py-3 text-[14px]">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" /></svg>
            You&apos;re going to <b>{domainOf(target.url)}</b>
          </span>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" checked={dontShow} onChange={(x) => setDontShow(x.target.checked)} className="h-5 w-5 accent-green" />Don&apos;t show this again
          </label>
          <a href={target.url} target="_blank" rel="noopener noreferrer" onClick={() => { if (dontShow) hide(); close(); }}
            className="flex h-14 items-center justify-center gap-2 rounded-[18px] bg-green text-[17px] font-bold text-white">Continue to {LINK[target.link_kind ?? "organizer"].label.toLowerCase()}<ExternalIcon /></a>
          <button onClick={close} className="h-12 rounded-[16px] border-2 border-line bg-surface text-[16px] font-bold">Cancel</button>
        </>
      ) : (
        <>
          <p className="m-0 text-[15px] leading-normal text-slate">Our team picks these DFW events from organizers&apos; public pages and refreshes the list every few days. Nayboro lists them; the organizers run them, and we aren&apos;t affiliated with them.</p>
          <p className="m-0 text-[15px] leading-normal text-slate">Times and prices can change: open the event&apos;s link to check before you go. Each link says where it goes: the organizer&apos;s site, a ticket seller or a local event guide.</p>
          <button onClick={close} className="h-12 rounded-[16px] bg-green text-[16px] font-bold text-white">Got it</button>
        </>
      )}
    </Sheet>
  );
  return { onOpen, openAbout: () => setAbout(true), panel };
}
