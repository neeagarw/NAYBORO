import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// After Admin › Waitlist switches site_mode, the cached home page (src/lib/landing.ts) must change at once.
// Also callable with the cron secret (Authorization: Bearer CRON_SECRET), for jobs and tests that change it directly.
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const byJob = !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
  if (!byJob) {
    const supabase = await createClient();
    const { data: isAdmin } = await supabase.rpc("is_admin");
    if (!isAdmin) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  }
  revalidateTag("site-mode", { expire: 0 });
  return NextResponse.json({ ok: true });
}
