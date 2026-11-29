"use client";

import { useState } from "react";
import { Sheet, Tag, ClockIcon, PinIcon, ExternalIcon, useDismissed } from "@/components/ui";
import { eventDateLine, fmtIn } from "@/lib/time";
import type { Event } from "./ExploreClient";

const domainOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** One event: Nayboro's own category icon, the date line, time, place, price and kind, "Event site", and interest.
 *  Tapping the event or "Event site" goes to the organizer's page (we list, we don't host). */
export function EventCard({ e, tz, on, interestLine, onToggle, onOpen }: {
  e: Event; tz: string; on: boolean; interestLine: string; onToggle: () => void; onOpen: (e: Event, ev: React.MouseEvent) => void;
}) {
  const time = e.time_label ?? (e.ends_at && fmtIn(e.ends_at, tz, { day: "numeric" }) !== fmtIn(e.starts_at, tz, { day: "numeric" })
    ? null : [e.starts_at, e.ends_at].filter(Boolean).map((x) => fmtIn(x!, tz, { hour: "numeric", minute: "2-digit" })).join(" to "));
  const place = [e.place_name, e.city].filter(Boolean).join(", ");
  // "Hosted by" only when it adds something (a temple hosting at its own temple says nothing new).
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const host = norm(e.host_name), venue = norm(e.place_name ?? "");
  const showHost = !!host && !(venue && (venue.includes(host) || host.includes(venue)));
  const when = [eventDateLine(e.starts_at, e.ends_at, tz), time || "times on the event site"].join(" · ");
  return (
    <article className="flex flex-col gap-3 rounded-[22px] border border-line-soft bg-surface p-4">
      <div className="flex gap-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon from /public */}
        <img src={`/event-icons/${e.icon ?? "nayboro-icon-gathering"}.png`} alt="" width={52} height={52} className="h-[52px] w-[52px] flex-none rounded-[14px] bg-green-tint" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {/* Title first and strongest; then one date-and-time line; then where; price always first in the tags. */}
          <h3 className="m-0 text-[18px] font-extrabold leading-[1.3]">
            <a href={e.url} target="_blank" rel="noopener noreferrer" onClick={(ev) => onOpen(e, ev)} className="underline-offset-2 hover:underline">{e.title}</a>
          </h3>
          <span className="flex items-start gap-1.5 text-[14px] font-semibold text-green"><span className="mt-0.5 flex-none"><ClockIcon /></span>{when}</span>
          {place && <span className="flex items-start gap-1.5 text-[14px] text-muted"><span className="mt-0.5 flex-none"><PinIcon size={15} /></span>{place}</span>}
          {showHost && <span className="text-[13px] text-muted">Hosted by {e.host_name}</span>}
          <span className="flex flex-wrap items-center gap-1.5 pt-1">
            {e.price_label && <Tag tone={e.price_label === "Free" ? "green" : "orange"}>{e.price_label}</Tag>}
            <Tag tone="blue">{e.kind}</Tag>
          </span>
        </div>
      </div>
      {/* Only a real count (5+, rule 4) gets a line; otherwise the row stays clean. */}
      {interestLine && <span className="text-[13px] font-semibold text-slate">{interestLine}</span>}
      <div className="flex items-center justify-between gap-3 border-t border-line-soft pt-3">
        <button aria-pressed={on} onClick={onToggle}
          className={`flex h-11 flex-none items-center justify-center rounded-[14px] border-2 border-green px-4 text-[15px] font-bold ${on ? "bg-green text-white" : "bg-surface text-green"}`}>{on ? "Interested" : "I'm interested"}</button>
        <a href={e.url} target="_blank" rel="noopener noreferrer" onClick={(ev) => onOpen(e, ev)}
          className="inline-flex min-h-11 flex-none items-center gap-1 text-[14px] font-bold text-green">Event site<ExternalIcon /><span className="sr-only"> (opens the organizer&apos;s page in a new tab)</span></a>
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
    <Sheet open={!!target || about} onClose={close} label="Opening the organizer's page" title={target ? "Opening the organizer’s page" : "About these events"}>
      {target ? (
        <>
          <p className="m-0 text-[15px] leading-normal text-slate">{target.host_name} runs this event. Nayboro lists it from their public page and isn&apos;t affiliated with them. Check their page for the latest times and prices.</p>
          <span className="flex items-center gap-2 rounded-xl bg-ground px-3.5 py-3 text-[14px]">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" /></svg>
            You&apos;re going to <b>{domainOf(target.url)}</b>
          </span>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" checked={dontShow} onChange={(x) => setDontShow(x.target.checked)} className="h-5 w-5 accent-green" />Don&apos;t show this again
          </label>
          <a href={target.url} target="_blank" rel="noopener noreferrer" onClick={() => { if (dontShow) hide(); close(); }}
            className="flex h-14 items-center justify-center gap-2 rounded-[18px] bg-green text-[17px] font-bold text-white">Continue to event site<ExternalIcon /></a>
          <button onClick={close} className="h-12 rounded-[16px] border-2 border-line bg-surface text-[16px] font-bold">Cancel</button>
        </>
      ) : (
        <>
          <p className="m-0 text-[15px] leading-normal text-slate">Our team picks these DFW events from organizers&apos; public pages and refreshes the list every few days. Nayboro lists them; the organizers run them, and we aren&apos;t affiliated with them.</p>
          <p className="m-0 text-[15px] leading-normal text-slate">Times and prices can change: tap &ldquo;Event site&rdquo; to check the organizer&apos;s page before you go.</p>
          <button onClick={close} className="h-12 rounded-[16px] bg-green text-[16px] font-bold text-white">Got it</button>
        </>
      )}
    </Sheet>
  );
  return { onOpen, openAbout: () => setAbout(true), panel };
}
