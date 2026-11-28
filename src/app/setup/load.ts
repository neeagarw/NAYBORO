import type { SupabaseClient } from "@supabase/supabase-js";
import type { Area, InterestGroup, Place, Initial } from "./SetupFlow";

/** Everything the profile form needs for someone who already has a profile (sign-up, /you/edit, /you/area). */
export async function loadProfileForm(supabase: SupabaseClient, userId: string) {
  const [{ data: myArea }, { data: interests }, { data: profile }, { data: roots }, { data: mine }, { data: settings }] = await Promise.all([
    supabase.from("profiles").select("areas(id,name,state,metros(name))").eq("id", userId).maybeSingle(),
    supabase.from("interests").select("id,label,group_name,group_sort,sort").order("group_sort").order("sort"),
    supabase.from("profiles").select("first_name,last_name,intro,area_id,root_level,photo_path").eq("id", userId).maybeSingle(),
    supabase.from("profile_roots").select("position, places(id,city,region,country)").eq("profile_id", userId).order("position"),
    supabase.from("profile_interests").select("interest_id").eq("profile_id", userId),
    supabase.from("app_settings").select("key,value").in("key", ["min_interests", "max_hometowns"]),
  ]);
  // Groups and their order come from the interests table (group_sort, sort).
  const groups: InterestGroup[] = [];
  for (const i of interests ?? []) {
    let g = groups.find((x) => x.title === i.group_name);
    if (!g) groups.push((g = { title: i.group_name, items: [] }));
    g.items.push({ id: i.id, label: i.label });
  }
  const setting = (k: string, d: number) => Number(settings?.find((x) => x.key === k)?.value ?? d);
  const ar = (myArea?.areas ?? null) as unknown as { id: number; name: string; state: string; metros: { name: string } } | null;
  const initialArea: Area | null = ar ? { id: ar.id, name: ar.name, state: ar.state, metro_name: ar.metros.name } : null;
  const initial: Initial | null = profile
    ? {
        first: profile.first_name ?? "",
        last: profile.last_name ?? "",
        intro: profile.intro ?? "",
        areaId: profile.area_id,
        level: profile.root_level,
        hasPhoto: !!profile.photo_path,
        roots: (roots ?? []).flatMap((r) => (r.places ? [r.places as unknown as Place] : [])),
        interests: (mine ?? []).map((m) => m.interest_id),
      }
    : null;
  return { groups, initialArea, initial, photoPath: (profile?.photo_path as string | null) ?? null, minInterests: setting("min_interests", 3), maxHometowns: setting("max_hometowns", 3) };
}
