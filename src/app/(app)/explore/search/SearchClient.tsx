"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getClient } from "@/lib/supabase/client";
import { BackIcon, SearchIcon, XIcon, Chip, ago, TONE_CLASS, Avatar, signPhotosClient } from "@/components/ui";

type Hit = { id: string; body: string; topic: string; answer_count: number; created_at: string; total: number; author_name: string | null; is_anonymous: boolean; author_photo: string | null };
const PAGE = 20;
let seq = 0;   // a late reply from an older search is ignored

export function SearchClient({ popular, place }: { popular: string[]; place: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [words, setWords] = useState("");          // what the shown results are for
  const [hits, setHits] = useState<Hit[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tones, setTones] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const more = useRef<HTMLDivElement>(null);

  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    void getClient().from("topics").select("name, tone").then(({ data }) => {
      if (data) setTones(Object.fromEntries(data.map((t) => [t.name as string, t.tone as string])));
    });
  }, []);

  async function run(q: string, offset = 0) {
    const id = ++seq;
    const w = q.trim();
    if (w.length < 2) { setWords(""); setHits([]); setTotal(0); return; }
    setBusy(true);
    const { data } = await getClient().rpc("search_questions", { p_q: w, p_offset: offset, p_limit: PAGE });
    if (id !== seq) return;
    const rows = (data ?? []) as Hit[];
    const signed = await signPhotosClient(rows.map((r) => r.author_photo));
    if (id !== seq) return;
    setPhotos((p) => ({ ...p, ...signed }));
    setBusy(false);
    setWords(w);
    setHits((prev) => (offset ? [...prev, ...rows] : rows));
    setTotal(rows[0]?.total ?? (offset ? total : 0));
  }

  // Wait for a 300ms pause and at least 2 letters; Enter searches right away.
  useEffect(() => {
    const t = setTimeout(() => { void run(text); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the text changes
  }, [text]);

  // Load more when the end of the list scrolls into view.
  useEffect(() => {
    const el = more.current;
    if (!el || hits.length >= total || busy) return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) void run(words, hits.length); });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-armed when the list grows
  }, [hits.length, total, busy]);

  const askHref = `/explore/ask?q=${encodeURIComponent(words || text.trim())}`;
  return (
    <div className="app-frame">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pb-8 pt-4">
        <div className="flex items-center gap-2.5">
          <button aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/explore"))}
            className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
          <form role="search" className="relative flex-1" onSubmit={(e) => { e.preventDefault(); void run(text); }}>
            <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"><SearchIcon /></span>
            <input ref={input} type="search" enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)}
              aria-label={`Search questions around ${place}`} placeholder="Search questions"
              className="h-12 w-full rounded-[16px] border-2 border-green bg-surface pl-11 pr-11 text-[16px] outline-none [&::-webkit-search-cancel-button]:hidden" />
            {text && <button type="button" aria-label="Clear search" onClick={() => { setText(""); input.current?.focus(); }}
              className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted"><XIcon /></button>}
          </form>
        </div>
        <h1 className="m-0 px-1 text-[15px] font-bold">Search questions around {place}</h1>

        {!words && text.trim().length < 2 && popular.length > 0 && (
          <section aria-label="Try searching for" className="flex flex-col gap-1.5 pt-2">
            <h2 className="m-0 text-xs font-bold tracking-[1px] text-muted">TRY SEARCHING FOR</h2>
            <div className="flex flex-wrap gap-x-2">
              {popular.map((p) => <Chip key={p} on={false} onClick={() => { setText(p); void run(p); }}>{p}</Chip>)}
            </div>
          </section>
        )}

        {words && hits.length > 0 && (
          <>
            <p role="status" className="m-0 text-[14px] text-muted">{`${total} ${total === 1 ? "question matches" : "questions match"} \u2018${words}\u2019`}</p>
            <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface [&>*+*]:border-t [&>*+*]:border-line-soft">
              {hits.map((h) => (
                <Link key={h.id} href={`/explore/q/${h.id}`} className="flex flex-col gap-1.5 px-4 py-3.5">
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <Avatar id={h.id} anon={h.is_anonymous} name={h.author_name ?? "?"} url={h.author_photo ? photos[h.author_photo] ?? null : null} size={24} radius={999} />
                    <span className="truncate"><b className="font-semibold text-ink">{h.is_anonymous ? "Anonymous" : h.author_name}</b> · {ago(h.created_at)}</span>
                  </span>
                  <span className="text-[16px] font-bold leading-snug">{h.body}</span>
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${TONE_CLASS[tones[h.topic] ?? "grey"] ?? TONE_CLASS.grey}`}>{h.topic}</span>
                    {h.answer_count} {h.answer_count === 1 ? "answer" : "answers"}
                  </span>
                </Link>
              ))}
            </div>
            <div ref={more} aria-hidden="true" className="h-2" />
            {busy && <div aria-label="Loading more" className="mx-1 h-16 animate-pulse rounded-2xl bg-line-soft motion-reduce:animate-none" />}
            <Link href={askHref} className="mx-auto flex min-h-11 items-center text-[15px] font-bold text-green">Didn&apos;t find it? Ask your own question</Link>
          </>
        )}

        {/* From the first letter typed until results arrive (the 300 ms pause included): never a blank screen. */}
        {text.trim().length >= 2 && (busy || text.trim() !== words) && hits.length === 0 && (
          <div role="status" aria-label="Searching" className="flex flex-col gap-2">
            {[0, 1].map((i) => <div key={i} className="h-[92px] animate-pulse rounded-[20px] bg-line-soft motion-reduce:animate-none" />)}
          </div>
        )}
        {words && hits.length === 0 && !busy && text.trim() === words && (
          <div className="flex flex-col items-center gap-3 px-2 py-10 text-center">
            <p role="status" className="m-0 text-[16px] text-muted">{`No questions about \u2018${words}\u2019 yet. Be the first to ask.`}</p>
            <Link href={askHref} className="flex min-h-12 items-center rounded-[14px] bg-green px-6 text-[16px] font-bold text-white">Ask it</Link>
          </div>
        )}
      </div>
    </div>
  );
}
