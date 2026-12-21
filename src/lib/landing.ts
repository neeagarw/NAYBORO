import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { waitlistStore } from "@/lib/store";

// Public, cookie-free reads for the logged-out home page, cached on the server (Dec 21 review: the home page used to
// paint the coming-soon placeholder first and then swap to the launched page; now it arrives in its final state).

function anon() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** 'open' after launch (Admin › Waitlist), else 'waitlist'. Cached for a few minutes. */
export async function siteMode(): Promise<"open" | "waitlist"> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-mode");
  if (waitlistStore() === "sheet") return "waitlist";
  const { data } = await anon().rpc("site_mode");
  return data === "open" ? "open" : "waitlist";
}

export type LandingPreview = {
  timezone?: string | null;
  question: { body: string; topic: string; answers: { name: string; body: string }[] } | null;
  event: { id: string; title: string; starts_at: string; ends_at: string | null; place_name: string; price_label: string; kind: string; icon: string | null } | null;
};

/** One Team question with the Team's answers, and the next curated event (landing_preview()). Cached for an hour. */
export async function landingPreview(): Promise<LandingPreview> {
  "use cache";
  cacheLife("hours");
  cacheTag("landing");
  if (waitlistStore() === "sheet") return { question: null, event: null };
  const { data } = await anon().rpc("landing_preview");
  return (data ?? { question: null, event: null }) as LandingPreview;
}

/** Footer year, cached with the shell (Cache Components forbids `new Date()` in static scope). */
export async function footerYear(): Promise<number> {
  "use cache";
  cacheLife({ stale: 86400, revalidate: 3600, expire: 604800 });
  return new Date().getFullYear();
}
