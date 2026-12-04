import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/Skeleton";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SideNav } from "@/components/SideNav";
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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Before launch only admins and beta testers get in (Admin → Waitlist).
  const { data: allowed } = await supabase.rpc("can_enter");
  if (!allowed) redirect("/?notyet=1");

  const { data: profile } = await supabase.from("profiles").select("onboarded_at").eq("id", user.id).maybeSingle();
  if (!profile?.onboarded_at) redirect("/setup");

  const shell = await shellData();
  // Laptops: the sidebar on the left and the page next to it; phones: just the page (bottom nav is in each page).
  return (
    <div className="lg:mx-auto lg:flex lg:max-w-[1260px] lg:items-start lg:gap-8 lg:px-6">
      <SideNav me={shell.me} badge={shell.badge} fresh={shell.fresh} admin={shell.admin} />
      <div className="lg:min-w-0 lg:flex-1">{children}</div>
    </div>
  );
}

/** First load only (later navigations keep the real sidebar): the same layout, with a quiet sidebar. */
function ShellSkeleton() {
  return (
    <div className="lg:mx-auto lg:flex lg:max-w-[1260px] lg:items-start lg:gap-8 lg:px-6">
      <div aria-hidden="true" className="hidden w-[220px] flex-none lg:block" />
      <div className="lg:min-w-0 lg:flex-1"><ScreenSkeleton /></div>
    </div>
  );
}
