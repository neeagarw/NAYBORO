import { Suspense } from "react";
import { ScreenSkeleton } from "@/components/Skeleton";
import { getUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { SettingsClient, type Prefs } from "./SettingsClient";

export const metadata = { title: "Settings" };

// You → Settings and privacy: profile, visibility, notification switches, privacy and safety, support, delete account.
export default function SettingsPage() {
  return (
    <Suspense fallback={<ScreenSkeleton kind="list" />}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  const supabase = await createClient();
  const user = await getUser();
  const [{ data: p }, { data: pub }, { data: root }, { count: blocked }] = await Promise.all([
    supabase.from("profiles").select("root_level, show_on_people, alert_answers, alert_hellos, alert_new_people, alert_events, email_alerts").eq("id", user!.id).maybeSingle(),
    supabase.from("public_profiles").select("area_name").eq("id", user!.id).maybeSingle(),
    supabase.from("profile_roots").select("position, places(city, region, country)").eq("profile_id", user!.id).eq("position", 1).maybeSingle(),
    supabase.from("blocks").select("blocked_id", { count: "exact", head: true }).eq("blocker_id", user!.id),
  ]);
  const place = (root?.places ?? null) as unknown as { city: string; region: string; country: string } | null;
  const prefs: Prefs = {
    answers: !!p?.alert_answers && !!p?.email_alerts,
    hellos: !!p?.alert_hellos && !!p?.email_alerts,
    new_people: !!p?.alert_new_people && !!p?.email_alerts,
    events: !!p?.alert_events && !!p?.email_alerts,
  };
  return (
    <SettingsClient
      prefs={prefs}
      level={(p?.root_level ?? "state") as "city" | "state" | "country" | "hidden"}
      place={place}
      area={pub?.area_name ?? ""}
      blocked={blocked ?? 0}
      userId={user!.id}
      onPeople={p?.show_on_people ?? true}
    />
  );
}
