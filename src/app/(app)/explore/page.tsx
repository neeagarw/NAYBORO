import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/Skeleton";
import { createClient } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { getAppConfig } from "@/lib/config";
import { UI } from "@/config/app";
import { listKey } from "@/lib/list-key";
import { AppShell } from "@/components/AppShell";
import { ExploreClient, type Question, type Answer, type Event } from "./ExploreClient";
import type { Roots } from "./RootsCard";

export const metadata = { title: "Explore" };

// Port of design/mockups/explore.html (Questions and Events tabs).
export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <Suspense fallback={<ScreenSkeleton kind="feed" title="Explore" tab="explore" />}>
      <Explore searchParams={searchParams} />
    </Suspense>
  );
}

async function Explore({ searchParams }: { searchParams: PageProps<"/explore">["searchParams"] }) {
  const { tab, chip } = await searchParams;
  const supabase = await createClient();
  const [cfg, { data: qs }, { data: evs }, { data: unanswered }, { data: rootsRow }] = await Promise.all([
    getAppConfig(),
    supabase.rpc("questions_for_me", { p_limit: UI.questionsPage }),
    supabase.rpc("events_for_me"),
    supabase.rpc("unanswered_count"),
    supabase.rpc("roots_nearby").maybeSingle(),
  ]);
  const roots = (rootsRow ?? null) as Roots | null;
  // "6 from Rajasthan interested": a safe count per event (5+), or nothing.
  const eventList = (evs ?? []) as Event[];
  const { data: ri } = eventList.length ? await supabase.rpc("event_roots_interest", { p_ids: eventList.map((e) => e.id) }) : { data: [] };
  const rootsInterest = Object.fromEntries(((ri ?? []) as { event_id: string; label: string; n: number | null }[])
    .filter((r) => r.n != null).map((r) => [r.event_id, `${r.n} from ${r.label} interested`]));
  const questions = (qs ?? []) as Question[];
  const { data: ans } = questions.length ? await supabase.rpc("answers_for", { qids: questions.map((q) => q.id) }) : { data: [] };
  const answers = (ans ?? []) as Answer[];
  const photos = await signPhotos([...answers.map((a) => a.photo_path), ...((qs ?? []) as Question[]).map((q) => q.author_photo), ...(roots?.faces ?? []).map((f) => f.photo)]);

  return (
    <AppShell tab="explore" title="Explore" compact>
      <ExploreClient
        key={listKey(questions, (q) => `${q.id}:${q.answer_count}`)}
        initialTab={tab === "events" ? "e" : "q"}
        initialEChip={chip === "Interested" ? "Interested" : "All"}
        questions={questions}
        answers={answers}
        events={eventList}
        rootsInterest={rootsInterest}
        photos={photos}
        topics={cfg.topics}
        tz={cfg.metro?.timezone ?? "UTC"}
        unanswered={unanswered ?? 0}
        roots={roots}
      />
    </AppShell>
  );
}
