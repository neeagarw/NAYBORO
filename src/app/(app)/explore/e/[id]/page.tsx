import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ScreenSkeleton } from "@/components/Skeleton";
import { createClient } from "@/lib/supabase/server";
import { getAppConfig } from "@/lib/config";
import { shellData } from "@/components/AppShell";
import { BottomNav } from "@/components/BottomNav";
import type { Event } from "../../ExploreClient";
import { EventView } from "./EventView";

export const metadata = { title: "Event" };

// One event (Events design handoff, Dec 13): the list row opens this. The schedule, host, price notes,
// address and the organizer's link live here, not on the list. event_detail applies the list's rules.
export default function EventPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ScreenSkeleton kind="feed" />}>
      <One params={params} />
    </Suspense>
  );
}

async function One({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [cfg, shell, { data: ev }, { data: ri }] = await Promise.all([
    getAppConfig(), shellData(),
    supabase.rpc("event_detail", { p_id: id }),
    supabase.rpc("event_roots_interest", { p_ids: [id] }),
  ]);
  if (!ev) notFound();
  const roots = ((ri ?? []) as { label: string; n: number | null }[]).find((r) => r.n != null);
  return (
    <div className="app-frame">
      <EventView e={ev as Event & { description: string | null }} tz={cfg.metro?.timezone ?? "UTC"}
        rootsLine={roots ? `${roots.n} from ${roots.label} interested` : null} />
      <BottomNav tab="explore" badge={shell.badge} me={shell.me} />
    </div>
  );
}
