import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ScreenSkeleton } from "@/components/Skeleton";
import { getUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { SetupFlow } from "@/app/setup/SetupFlow";
import { loadProfileForm } from "@/app/setup/load";

export const metadata = { title: "My area" };

export default function Page() {
  return (
    <Suspense fallback={<ScreenSkeleton kind="form" />}>
      <MyArea />
    </Suspense>
  );
}

async function MyArea() {
  const supabase = await createClient();
  const user = await getUser();
  if (!user) redirect("/login?next=/you/area");
  const f = await loadProfileForm(supabase, user.id);
  if (!f.initial || !f.initialArea) redirect("/setup");
  const photos = await signPhotos([f.photoPath]);
  // The key remounts the form with fresh values each visit (Next.js keeps the last screen of a route alive).
  return <SetupFlow key={JSON.stringify(f.initial)} mode="area" photoUrl={f.photoPath ? photos[f.photoPath] ?? null : null} userId={user.id} initialArea={f.initialArea} groups={f.groups} initial={f.initial} minInterests={f.minInterests} maxHometowns={f.maxHometowns} />;
}
