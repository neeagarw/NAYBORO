import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/Skeleton";
import { getUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { getAppConfig } from "@/lib/config";
import { AskClient } from "./AskClient";

export const metadata = { title: "Ask a question" };

// Port of design/mockups/ask.html.
// ?q= comes from "Ask it" when an Explore search found nothing: the question starts with those words.
export default function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<ScreenSkeleton kind="form" />}>
      <Ask searchParams={searchParams} />
    </Suspense>
  );
}

async function Ask({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  const user = await getUser();
  const [cfg, { data: me }, { data: area }] = await Promise.all([
    getAppConfig(),
    supabase.from("public_profiles").select("display_name").eq("id", user!.id).maybeSingle(),
    supabase.rpc("me_area").maybeSingle(),
  ]);
  const a = area as { name: string; metro: string } | null;
  return <AskClient userId={user!.id} name={me?.display_name ?? "You"} area={a?.name ?? ""} topics={cfg.topics} initialText={(q ?? "").slice(0, 300)} />;
}
