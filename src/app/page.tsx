import { Suspense } from "react";
import { getUser } from "@/lib/supabase/user";
import { Welcome } from "@/components/Welcome";
import { DeletedNotice } from "@/components/DeletedNotice";
import { ComingSoon, ComingSoonShell } from "@/components/ComingSoon";
import { waitlistStore, isBetaSite, publicSiteUrl } from "@/lib/store";
import { siteMode, landingPreview } from "@/lib/landing";
import { BetaGate } from "@/components/BetaGate";

// Home page. Before launch (site_mode = 'waitlist') it's the coming-soon waitlist page (or the beta front page);
// after launch (Admin → Waitlist → Open Nayboro) it's the welcome page.
// Dec 21: the launch state comes from a cached, cookie-free lookup, so the launched page is sent whole on the first
// paint. It used to stream the coming-soon placeholder first and then swap, which read as two contradictory pages.
export default async function Home({ searchParams }: PageProps<"/">) {
  const mode = await siteMode();
  if (mode === "open") {
    const preview = await landingPreview();
    return <><DeletedNotice /><Welcome google={process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "1"} preview={preview} /></>;
  }
  return (
    <Suspense fallback={<ComingSoonShell beta={isBetaSite()} />}>
      <BeforeLaunch searchParams={searchParams} />
    </Suspense>
  );
}

// Before launch: the waitlist (it reads the visitor's cookies and ?ref=, so it renders per request).
async function BeforeLaunch({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  const ref = typeof sp.ref === "string" ? sp.ref : null;
  const year = new Date().getFullYear();
  if (waitlistStore() === "sheet") return <ComingSoon refCode={ref} signedInEmail={null} guessedCity={null} year={year} showLogin={false} />;
  const user = await getUser();
  const email = sp.notyet ? user?.email ?? null : null;
  if (isBetaSite()) return <><DeletedNotice /><BetaGate notListedEmail={email} joinUrl={publicSiteUrl()} year={year} /></>;
  return <><DeletedNotice /><ComingSoon refCode={ref} signedInEmail={email} guessedCity={null} year={year} showLogin /></>;
}
