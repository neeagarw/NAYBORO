import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/Skeleton";
import { createClient } from "@/lib/supabase/server";
import { SearchClient } from "./SearchClient";

export const metadata = { title: "Search questions" };

// Search runs on the server (search_questions: full-text + typo-tolerant, your area first, 20 at a time).
export default function SearchPage() {
  return (
    <Suspense fallback={<ScreenSkeleton kind="list" />}>
      <Search />
    </Suspense>
  );
}

async function Search() {
  const supabase = await createClient();
  const [{ data: popular }, { data: area }] = await Promise.all([
    supabase.rpc("popular_searches"),
    supabase.rpc("me_area").maybeSingle(),
  ]);
  const a = area as { name: string } | null;
  return <SearchClient popular={(popular ?? []) as string[]} place={a?.name ?? "you"} />;
}
