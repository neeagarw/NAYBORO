import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ScreenSkeleton } from "@/components/Skeleton";
import { AdminClient, type TeamRow, type WaitingEvent, type Report, type Contact, type Paused, type EventRow, type WaitlistInfo } from "./AdminClient";

export const metadata = { title: "Admin" };

// Moderation and events for the Nayboro team. Only people in the `admins` table can open it;
// everyone else gets "not found" (the database refuses the data anyway).
export default function AdminPage() {
  return (
    <Suspense fallback={<ScreenSkeleton kind="list" />}>
      <Admin />
    </Suspense>
  );
}

async function Admin() {
  const supabase = await createClient();
  const { data: ok } = await supabase.rpc("is_admin");
  if (!ok) notFound();
  const [{ data: reports }, { data: contact }, { data: paused }, { data: events }, { data: waitlist }, { data: team }, { data: waiting }, { count: seeded }] = await Promise.all([
    supabase.rpc("admin_reports"),
    supabase.rpc("admin_contact_messages"),
    supabase.rpc("admin_suspended"),
    supabase.from("events").select("id, title, starts_at, place_name, price_label, kind, host_name, url, areas(metros(timezone))").order("starts_at", { ascending: false }).limit(100),
    supabase.rpc("admin_waitlist"),
    supabase.rpc("admin_team"),
    supabase.from("events").select("id, title, starts_at, url, host_name, event_notes(verify_note)").eq("published", false).order("starts_at"),
    supabase.from("questions").select("id", { count: "exact", head: true }).not("seed_key", "is", null),
  ]);
  return (
    <AdminClient
      reports={(reports ?? []) as Report[]}
      contact={(contact ?? []) as Contact[]}
      paused={(paused ?? []) as Paused[]}
      waitlist={waitlist as WaitlistInfo}
      team={(team ?? []) as TeamRow[]}
      waiting={(waiting ?? []).map((e) => ({ id: e.id, title: e.title, starts_at: e.starts_at, url: e.url, host_name: e.host_name,
        note: (e.event_notes as unknown as { verify_note: string } | null)?.verify_note ?? "" })) as WaitingEvent[]}
      seededQuestions={seeded ?? 0}
      events={(events ?? []).map((e) => ({ ...e, timezone: (e.areas as unknown as { metros: { timezone: string } } | null)?.metros.timezone ?? "UTC" })) as EventRow[]}
    />
  );
}
