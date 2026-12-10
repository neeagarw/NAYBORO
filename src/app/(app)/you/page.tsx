import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/Skeleton";
import { AppShell } from "@/components/AppShell";
import { getUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { getAppConfig } from "@/lib/config";
import { YouClient } from "./YouClient";

export const metadata = { title: "You" };

// The You tab: your card, how complete your profile is, your questions and events, settings, help, log out.
export default function YouPage() {
  return (
    <Suspense fallback={<ScreenSkeleton kind="list" title="You" tab="you" />}>
      <You />
    </Suspense>
  );
}

async function You() {
  const supabase = await createClient();
  const user = await getUser();
  const [cfg, { data: p }, { data: pub }, { data: ints }, { data: counts }, { data: admin }] = await Promise.all([
    getAppConfig(),
    supabase.from("profiles").select("intro, photo_path").eq("id", user!.id).maybeSingle(),
    supabase.from("public_profiles").select("display_name, shown_root").eq("id", user!.id).maybeSingle(),
    supabase.from("profile_interests").select("interests(label, sort)").eq("profile_id", user!.id),
    supabase.rpc("my_counts").maybeSingle(),
    supabase.rpc("is_admin"),
  ]);
  const photos = await signPhotos([p?.photo_path ?? null]);
  const interests = (ints ?? []).map((r) => r.interests as unknown as { label: string; sort: number }).sort((a, b) => a.sort - b.sort).map((i) => i.label);
  const c = (counts ?? { questions: 0, events: 0 }) as { questions: number; events: number };
  return (
    <AppShell tab="you" title="You">
      <YouClient
        userId={user!.id}
        name={pub?.display_name ?? "You"}
        line={[pub?.shown_root && `From ${pub.shown_root}`, cfg.metro?.name && `Lives near ${cfg.metro.name}`].filter(Boolean).join(" · ")}
        interests={interests}
        photo={p?.photo_path ? photos[p.photo_path] : null}
        hasPhoto={!!p?.photo_path}
        hasIntro={!!p?.intro?.trim()}
        questions={c.questions}
        events={c.events}
        admin={!!admin}
      />
    </AppShell>
  );
}
