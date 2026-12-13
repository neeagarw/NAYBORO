"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BackIcon, ClockIcon, PinIcon, ExternalIcon, ShareIcon, useToast } from "@/components/ui";
import { getClient } from "@/lib/supabase/client";
import { eventSchedule } from "@/lib/event-time";
import { EVENT_CATEGORIES } from "@/config/app";
import { eventCategory } from "@/lib/event-icon";
import type { Event } from "../../ExploreClient";
import { BookmarkIcon, EventTile, LINK, useLeavingPanel } from "../../EventCard";

const Row = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => (
  <div className="flex items-start gap-3 py-3"><span aria-hidden="true" className="mt-0.5 flex w-5 flex-none justify-center text-green">{icon}</span><div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[14px]">{children}</div></div>
);
const TagIcon = () => <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12V4h8l9 9-8 8z" /><circle cx="7.5" cy="8.5" r="1.5" /></svg>;
const PeopleIcon = () => <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></svg>;

/** The event page: what, when (full schedule), where (with directions), price, host, who's interested, the
 *  description, then Save, Share and the organizer's link. We list, we don't host: the link goes out. */
export function EventView({ e, tz, rootsLine }: { e: Event & { description: string | null }; tz: string; rootsLine: string | null }) {
  const router = useRouter();
  const [toast, toastNode] = useToast();
  const [saved, setSaved] = useState(e.i_am_interested);
  const leaving = useLeavingPanel();
  const { date, time } = eventSchedule(e, tz);
  const count = e.interested_count != null ? e.interested_count + (saved && !e.i_am_interested ? 1 : !saved && e.i_am_interested ? -1 : 0) : null;
  const interest = rootsLine ?? (count != null && count >= 5 ? `${count} people near you are interested` : null);
  const link = LINK[e.link_kind ?? "organizer"];
  const place = [e.place_name, e.address, e.city].map((x) => (x ?? "").trim()).filter(Boolean)
    .filter((x, i, all) => !all.slice(0, i).some((y) => y.toLowerCase().includes(x.toLowerCase())));
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.join(", "))}`;
  const price = !e.price_label || e.price_label === "Tickets" ? "See the organizer's page for tickets" : e.price_label === "Free" ? "Free" : e.price_label;

  async function toggle() {
    const on = !saved;
    setSaved(on);
    const sb = getClient();
    const me = (await sb.auth.getSession()).data.session!.user.id;
    const { error } = on ? await sb.from("event_interest").insert({ event_id: e.id, profile_id: me })
      : await sb.from("event_interest").delete().eq("event_id", e.id).eq("profile_id", me);
    if (error) { setSaved(!on); toast("Couldn't save that. Please try again."); }
    else toast(on ? "Saved. Find it under Saved in Events." : "Removed from Saved");
  }
  async function share() {
    const url = `${location.origin}/explore/e/${e.id}`;
    try {
      const nav: Navigator = navigator;
      if (typeof nav.share === "function") await nav.share({ title: e.title, url });
      else { await nav.clipboard.writeText(url); toast("Link copied"); }
    } catch { /* closed */ }
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-6 pt-4">
        <div className="flex items-center gap-3">
          <button aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/explore?tab=events"))}
            className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
          <span className="text-[16px] font-bold">Event</span>
        </div>
        <section className="flex flex-col rounded-[18px] border border-line bg-surface px-4 pb-1 pt-4">
          <div className="flex items-center gap-3.5">
            <EventTile kind={e.kind} title={e.title} icon={e.icon} size={64} />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-[12px] font-semibold text-muted">{EVENT_CATEGORIES[eventCategory(e)].label}</span>
              <h1 className="m-0 text-[19px] font-bold leading-[1.3]">{e.title}</h1>
            </div>
          </div>
          <div className="mt-2 flex flex-col divide-y divide-line-soft">
            <Row icon={<ClockIcon size={17} />}><b className="font-semibold text-green">{date}</b><span className="text-slate">{time}</span></Row>
            {place.length > 0 && (
              <Row icon={<PinIcon size={17} />}>
                <span className="font-semibold">{place[0]}</span>
                {place.length > 1 && <span className="text-slate">{place.slice(1).join(", ")}</span>}
                <a href={maps} target="_blank" rel="noopener noreferrer" className="-my-2 inline-flex min-h-11 items-center gap-1 self-start font-bold text-green">Directions<ExternalIcon size={14} /><span className="sr-only"> (opens Google Maps)</span></a>
              </Row>
            )}
            <Row icon={<TagIcon />}><span>{price}</span></Row>
            {e.host_name && <Row icon={<PeopleIcon />}><span>Hosted by <b className="font-semibold">{e.host_name}</b></span>{interest && <span className="text-slate">{interest}</span>}</Row>}
          </div>
        </section>
        {e.description && <p className="m-0 whitespace-pre-wrap px-1 text-[14px] leading-[1.55] text-slate">{e.description}</p>}
        <div className="flex gap-2.5">
          <button aria-pressed={saved} onClick={toggle}
            className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-[16px] border-2 text-[15px] font-bold ${saved ? "border-green bg-green-tint text-green" : "border-line bg-surface text-ink"}`}>
            <BookmarkIcon filled={saved} />{saved ? "Saved" : "Save"}
          </button>
          <button onClick={share} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[16px] border-2 border-line bg-surface text-[15px] font-bold"><ShareIcon size={18} />Share</button>
        </div>
        <a href={e.url} target="_blank" rel="noopener noreferrer" onClick={(ev) => leaving.onOpen(e, ev)}
          className="flex h-12 items-center justify-center gap-2 rounded-[16px] bg-green text-[16px] font-bold text-white">{link.label}<ExternalIcon /><span className="sr-only"> ({link.sr})</span></a>
        <p className="m-0 px-1 text-center text-[12px] leading-normal text-muted">
          Nayboro lists this event; {e.host_name || "the organizer"} runs it. Check times and prices on their page before you go.{" "}
          <button onClick={leaving.openAbout} className="font-semibold text-green underline underline-offset-2">About these events</button>
        </p>
      </div>
      {leaving.panel}
      {toastNode}
    </>
  );
}
