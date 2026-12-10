import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/Skeleton";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/supabase/user";
import { shellData } from "@/components/AppShell";

// Every page in (app) needs a signed-in user who has finished setup.
// The check reads cookies (request-time data), so it sits inside Suspense.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect("/login");
  // Start the tab bar's data now (badge, bell dot, your photo); the page picks it up from cache when it renders.
  void shellData();

  // Before launch only admins and beta testers get in (Admin → Waitlist); then: setup finished?
  const supabase = await createClient();
  const [{ data: allowed }, { data: profile }] = await Promise.all([
    supabase.rpc("can_enter"),
    supabase.from("profiles").select("onboarded_at").eq("id", user.id).maybeSingle(),
  ]);
  if (!allowed) redirect("/?notyet=1");
  if (!profile?.onboarded_at) redirect("/setup");

  // Every screen size shows the phone app (framed in the middle on computers; design, Dec 9).
  // The bottom nav and the bell are in each page; Admin is under You.
  return <>{children}</>;
}

/** First load only. */
function ShellSkeleton() {
  return <ScreenSkeleton />;
}
