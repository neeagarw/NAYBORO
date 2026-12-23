import type { Metadata } from "next";
import { Suspense } from "react";
import { BetaGate } from "@/components/BetaGate";
import { Welcome } from "@/components/Welcome";
import { APP } from "@/config/app";
import { DeletedNotice } from "@/components/DeletedNotice";
import { RefCapture } from "@/components/RefCapture";
import { footerYear, siteMode } from "@/lib/landing";
import { isBetaSite, publicSiteUrl } from "@/lib/store";
import { getUser } from "@/lib/supabase/user";

// One server-rendered landing page, open to everyone. The launch state comes from the
// cached site_mode read, so the static shell, the title, and the social cards always
// agree — there is no client-side swap and no waitlist page.

export async function generateMetadata(): Promise<Metadata> {
  if (isBetaSite()) {
    return {
      title: { absolute: "Nayboro · Private beta" },
      description: "The private beta of Nayboro. Invited testers sign in here.",
      robots: { index: false, follow: false },
    };
  }
  const title = "Nayboro — Meet people from your hometown";
  const description = "Meet people from your hometown. They may already be your neighbors. Find your people, local events, and ask anything local. Free, 18+, and your exact location is never shared.";
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, siteName: APP.name, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const year = await footerYear();
  if (isBetaSite()) {
    return (
      <Suspense fallback={<BetaGate notListedEmail={null} joinUrl={publicSiteUrl()} year={year} />}>
        <BetaGateDynamic searchParams={searchParams} year={year} />
      </Suspense>
    );
  }
  // The mode is still read server-side (it gates the app itself), but the landing is the
  // same open page in both states: no waitlist capture, no whole-page swap.
  await siteMode();
  return (
    <>
      <DeletedNotice />
      <RefCapture />
      <Suspense fallback={null}>
        <NotYetBanner searchParams={searchParams} />
      </Suspense>
      <Welcome year={year} />
    </>
  );
}

async function BetaGateDynamic({ searchParams, year }: { searchParams: PageProps<"/">["searchParams"]; year: number }) {
  const { notyet } = await searchParams;
  const user = await getUser();
  return <BetaGate notListedEmail={notyet ? user?.email ?? null : null} joinUrl={publicSiteUrl()} year={year} />;
}

/** A signed-in account that cannot enter yet (only possible while site_mode is not open). */
async function NotYetBanner({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const { notyet } = await searchParams;
  if (!notyet) return null;
  const user = await getUser();
  if (!user) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-3 z-50 mx-auto w-fit max-w-[92vw] rounded-2xl bg-teal px-4 py-3 text-sm font-semibold text-white shadow-lg">
      You&apos;re signed in as <b>{user.email}</b>, but Nayboro isn&apos;t open for everyone yet. Please check back soon.
      <form action="/auth/signout" method="post" className="inline"><button className="ml-1 font-bold underline">Log out</button></form>
    </div>
  );
}
