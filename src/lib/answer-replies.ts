"use client";

import { useEffect, useState } from "react";
import { getClient } from "@/lib/supabase/client";

export type Reply = { id: string; answer_id: string; author_id: string; display_name: string; photo_path: string | null; body: string; is_mine: boolean; created_at: string };

// Every answer on screen asks for its replies; one replies_for call answers them all (batched per tick).
const cache = new Map<string, Reply[]>();
const listeners = new Map<string, Set<(r: Reply[]) => void>>();
let pending = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  const ids = [...pending];
  pending = new Set();
  timer = null;
  for (let i = 0; i < ids.length; i += 60) {
    const part = ids.slice(i, i + 60);
    const { data } = await getClient().rpc("replies_for", { aids: part });
    const rows = (data ?? []) as Reply[];
    for (const id of part) publish(id, rows.filter((r) => r.answer_id === id));
  }
}
function publish(id: string, list: Reply[]) {
  cache.set(id, list);
  listeners.get(id)?.forEach((fn) => fn(list));
}
function request(id: string) {
  pending.add(id);
  timer ??= setTimeout(flush, 0);
}

/** An answer's replies, oldest first; reload() asks again (after you reply or delete). */
export function useReplies(answerId: string) {
  const [list, setList] = useState<Reply[]>(cache.get(answerId) ?? []);
  useEffect(() => {
    const set = listeners.get(answerId) ?? new Set();
    set.add(setList);
    listeners.set(answerId, set);
    if (!cache.has(answerId)) request(answerId);
    return () => { set.delete(setList); };
  }, [answerId]);
  return { replies: list, reload: () => request(answerId) };
}
