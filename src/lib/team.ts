"use client";

import { useSyncExternalStore } from "react";
import { getClient } from "@/lib/supabase/client";

// The Nayboro Team accounts (Dec 19 review: label their posts so early members never mistake them for made-up
// personas). Fetched once per page load and shared by every card.
let ids: ReadonlySet<string> = new Set();
let started = false;
const listeners = new Set<() => void>();

function load() {
  if (started) return;
  started = true;
  void getClient().rpc("team_ids").then(({ data }) => {
    if (Array.isArray(data) && data.length) { ids = new Set(data as string[]); listeners.forEach((l) => l()); }
  });
}
function subscribe(l: () => void) { listeners.add(l); load(); return () => { listeners.delete(l); }; }
const empty: ReadonlySet<string> = new Set();

/** Is this author one of the Nayboro Team? (false until the list arrives, and for anonymous posts) */
export function useTeamIds(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => ids, () => empty);
}
