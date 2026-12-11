"use client";

import { useEffect, useState } from "react";
import { getClient } from "@/lib/supabase/client";

type Counts = { like_count: number; i_liked: boolean };

// Every card on a screen asks for its likes; one question_counts_for call answers them all (batched per tick).
const cache = new Map<string, Counts>();
let pending = new Map<string, ((c: Counts) => void)[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

function load(id: string): Promise<Counts> {
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    pending.set(id, [...(pending.get(id) ?? []), resolve]);
    timer ??= setTimeout(flush, 0);
  });
}

async function flush() {
  const batch = pending;
  pending = new Map();
  timer = null;
  const ids = [...batch.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    const { data } = await getClient().rpc("question_counts_for", { qids: part });
    const got = new Map(((data ?? []) as ({ question_id: string } & Counts)[]).map((r) => [r.question_id, { like_count: Number(r.like_count), i_liked: r.i_liked }]));
    for (const id of part) {
      const c = got.get(id) ?? { like_count: 0, i_liked: false };
      cache.set(id, c);
      batch.get(id)?.forEach((done) => done(c));
    }
  }
}

/** A question's likes, and a toggle that updates at once and then asks the database (which has the last word). */
export function useQuestionLike(id: string) {
  const [c, setC] = useState<Counts>(cache.get(id) ?? { like_count: 0, i_liked: false });
  useEffect(() => {
    let live = true;
    load(id).then((x) => { if (live) setC(x); });
    return () => { live = false; };
  }, [id]);
  async function toggle() {
    const next = { like_count: c.like_count + (c.i_liked ? -1 : 1), i_liked: !c.i_liked };
    setC(next); cache.set(id, next);
    const { data, error } = await getClient().rpc("toggle_question_like", { p_question: id });
    if (error) { setC(c); cache.set(id, c); return error.message; }
    if (data !== next.i_liked) { const fixed = { like_count: c.like_count + (data ? 1 : 0) - (c.i_liked ? 1 : 0), i_liked: !!data }; setC(fixed); cache.set(id, fixed); }
    return null;
  }
  return { ...c, toggle };
}
