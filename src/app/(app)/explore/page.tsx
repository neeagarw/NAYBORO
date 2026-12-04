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
  const { tab, chip, cat } = await searchParams;
  const supabase = await createClient();
  const [cfg, { data: qs }, { data: evs }, { data: unanswered }, { data: rootsRow }, { data: tcounts, error: tcErr }] = await Promise.all([
    getAppConfig(),
    supabase.rpc("questions_for_me", { p_limit: UI.questionsPage }),
    supabase.rpc("events_for_me"),
    supabase.rpc("unanswered_count"),
    supabase.rpc("roots_nearby").maybeSingle(),
    supabase.rpc("my_topic_counts"),
  ]);
  // Only topic chips that lead to questions (all of them if the count failed).
  const withQs = new Set(((tcounts ?? []) as { topic: string; n: number }[]).filter((t) => t.n > 0).map((t) => t.topic));
  const chipTopics = tcErr ? cfg.topics : cfg.topics.filter((t) => withQs.has(t.name));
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
    <AppShell tab="explore" title="Explore" compact wide>
      <ExploreClient
        key={listKey(questions, (q) => `${q.id}:${q.answer_count}`)}
        initialTab={tab === "events" ? "e" : "q"}
        initialEChip={chip === "This week" ? "Next 7 days" : ["Next 7 days", "Free", "Interested"].includes(String(chip)) ? String(chip) : "All"}
        initialEKind={typeof cat === "string" && eventList.some((e) => e.kind === cat) ? cat : null}
        questions={questions}
        answers={answers}
        events={eventList}
        rootsInterest={rootsInterest}
        photos={photos}
        topics={cfg.topics}
        chipTopics={chipTopics.map((t) => t.name)}
        tz={cfg.metro?.timezone ?? "UTC"}
        metro={cfg.metro?.name ?? ""}
        unanswered={unanswered ?? 0}
        roots={roots}
      />
    </AppShell>
  );
}
