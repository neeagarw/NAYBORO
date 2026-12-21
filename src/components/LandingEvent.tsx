"use client";

import { useSyncExternalStore } from "react";
import { EventTile } from "@/app/(app)/explore/EventCard";
import { eventWhen } from "@/lib/event-time";
import type { LandingPreview } from "@/lib/landing";

// The next curated event on the home page. Its date line ("Sat, Dec 26 · 6 PM", "Tomorrow") depends on today, so it
// is worked out in the browser; the cached page stays the same for everyone.
const noSubscribe = () => () => {};
export function LandingEvent({ event, tz }: { event: NonNullable<LandingPreview["event"]>; tz: string }) {
  const when = useSyncExternalStore(noSubscribe, () => eventWhen(event, tz), () => "");
  return (
    <div className="flex items-center gap-4 rounded-3xl border border-line-soft bg-surface p-4">
      <EventTile kind={event.kind} title={event.title} icon={event.icon} size={64} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <b className="text-[16px] leading-snug">{event.title}</b>
        <span className="text-[13px] font-semibold text-green">{when || "\u00a0"}</span>
        <span className="text-[13px] text-muted">{event.place_name} · {event.price_label}</span>
      </div>
    </div>
  );
}
