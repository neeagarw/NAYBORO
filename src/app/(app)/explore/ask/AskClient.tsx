"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getClient } from "@/lib/supabase/client";
import { Chip, friendly, useToast, TONE_CLASS } from "@/components/ui";
import { SELLING_PATTERN } from "@/config/app";

type TopicCfg = { name: string; keywords: string[]; tone?: string };
const MAX = 300;

/** The Ask screen: question box, topic (the asker picks one; required), Ask anonymously, then a "Your question is live" screen. */
export function AskClient({ userId, name, area, topics, initialText = "" }: { userId: string; name: string; area: string; topics: TopicCfg[]; initialText?: string }) {
  const router = useRouter();
  const [toast, toastNode] = useToast();
  const [text, setText] = useState(initialText.slice(0, MAX));
  const [anon, setAnon] = useState(false);
  // Every question has a title and a description (PRD Phase 0).
  const [details, setDetails] = useState("");
  const [manual, setManual] = useState<string | null>(null);
  const [discard, setDiscard] = useState(false);
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState<{ body: string; topic: string } | null>(null);

  // The draft survives a refresh or a closed tab (this browser, this account) until it's posted or discarded.
  const draftKey = `nayboro-ask-draft:${userId}`;
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const d = JSON.parse(localStorage.getItem(draftKey) ?? "null") as { text?: string; details?: string; topic?: string | null; anon?: boolean } | null;
        if (d && !initialText) {
          // Never over anything typed before the draft loaded.
          if (d.text) setText((cur) => (cur ? cur : d.text!.slice(0, MAX)));
          if (d.details) setDetails((cur) => (cur ? cur : d.details!));
          if (d.topic && topics.some((x) => x.name === d.topic)) setManual(d.topic);
          if (d.anon) setAnon(true);
        }
      } catch { /* private mode or bad JSON: start empty */ }
      setRestored(true);
    }, 0);
    return () => clearTimeout(t);
  }, [draftKey, initialText, topics]);
  useEffect(() => {
    if (!restored) return;
    try {
      // Only what the person wrote: a question prefilled from search ("Ask it") isn't a draft until they change it.
      const untouched = text === initialText.slice(0, MAX) && !details && !manual && !anon;
      if (!text.trim() && !details.trim()) localStorage.removeItem(draftKey);
      else if (!untouched) localStorage.setItem(draftKey, JSON.stringify({ text, details, topic: manual, anon }));
    } catch { /* storage full or blocked */ }
  }, [restored, draftKey, text, details, manual, anon, initialText]);
  const clearDraft = () => { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } };

  // The same topics as Explore's chips (one source: the topics table), General included.
  const topic = manual || null;
  const selling = SELLING_PATTERN.test(text);
  const ready = text.trim().length >= 10 && details.trim().length >= 10 && !selling && !SELLING_PATTERN.test(details) && !!topic;
  const choices = topics;
  const missing = [text.trim().length < 10 && "your question", details.trim().length < 10 && "details", !topic && "a topic"].filter(Boolean) as string[];

  async function post() {
    setPosting(true);
    if (!topic) return;
    const body = text.trim(), t = topic;
    const { error } = await getClient().from("questions").insert({ author_id: userId, body, details: details.trim(), topic: t, scope: "near", is_anonymous: anon });
    setPosting(false);
    if (error) return toast(friendly(error, "Couldn't post. Please try again."));
    clearDraft();
    setPosted({ body, topic: t });
  }

  if (posted) {
    const tone = TONE_CLASS[topics.find((t) => t.name === posted.topic)?.tone ?? "grey"] ?? TONE_CLASS.grey;
    return (
      <div className="app-frame">
        <main className="flex flex-1 flex-col items-center gap-4 overflow-y-auto px-6 pb-6 pt-16 text-center">
          <span aria-hidden="true" className="flex h-20 w-20 items-center justify-center rounded-full bg-green-tint text-green">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
          <h1 className="m-0 font-display text-[22px] font-extrabold">Your question is live</h1>
          <p className="m-0 text-[15px] text-muted">We&apos;ll let you know when someone answers.</p>
          <div className="mt-2 flex w-full flex-col gap-2 rounded-[20px] border border-line-soft bg-surface p-3.5 text-left">
            <span className="text-[12px] text-muted">{anon ? "Anonymous" : name} · Just now</span>
            <b className="text-[16px] leading-snug">{posted.body}</b>
            {details.trim() && <span className="text-[13px] text-slate">{details.trim()}</span>}
            <span className={`self-start rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{posted.topic}</span>
          </div>
        </main>
        <div className="px-4 pb-6 pt-3">
          <Link href="/explore" className="flex h-12 items-center justify-center rounded-[18px] bg-green text-[16px] font-bold text-white">Back to Explore</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="app-frame">
      <div className="grid grid-cols-[auto_1fr_auto] items-center px-4 pb-2 pt-4">
        <button onClick={() => (text.trim() || details.trim() ? setDiscard(true) : router.push("/explore"))} className="min-h-11 w-[72px] text-left text-[15px] font-semibold">Cancel</button>
        <h1 className="m-0 text-center text-[16px] font-bold">Ask a question</h1>
        <span aria-hidden="true" className="w-[72px]" />
      </div>
      {discard && (
        <div className="mx-5 mb-2 flex items-center gap-2 rounded-2xl bg-orange-tint py-2 pl-3.5 pr-2 text-sm font-semibold text-orange-ink">
          <span className="flex-1">Discard this question?</span>
          <button onClick={() => setDiscard(false)} className="h-11 rounded-[14px] bg-white px-4 text-sm font-bold text-green">Keep</button>
          <button onClick={() => { clearDraft(); router.push("/explore"); }} className="h-11 rounded-[14px] bg-orange px-4 text-sm font-bold text-ink">Discard</button>
        </div>
      )}

      <main className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-5 pt-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="q" className="text-[14px] font-bold">Your question <span className="font-normal text-muted">(required, at least 10 characters)</span></label>
          <textarea id="q" maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="One line, like a title: Where can I find fresh curry leaves near Irving?"
            className="h-[96px] w-full resize-none rounded-[18px] border-2 border-line bg-surface px-4 py-3 text-[16px] leading-normal outline-none focus:border-green" />
          <span className="flex justify-between gap-3 text-[12px]">
            <span className={selling ? "font-semibold text-warn" : "text-muted"}>{selling ? "This looks like selling or an ad. Explore is for questions about life here." : ""}</span>
            <span className="flex-none text-muted" aria-live="polite">{text.length} / {MAX}</span>
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="qd" className="text-[14px] font-bold">Details <span className="font-normal text-muted">(required, at least 10 characters)</span></label>
          <textarea id="qd" maxLength={800} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="A little context helps people answer: what you've tried, where you are, when you need it."
            className="h-[110px] w-full resize-none rounded-[18px] border-2 border-line bg-surface px-4 py-3 text-[15px] leading-normal outline-none focus:border-green" />
          <span className="flex justify-between gap-3 text-[12px] text-muted">
            <span className={details.trim().length > 0 && details.trim().length < 10 ? "font-semibold text-warn" : ""}>{details.trim().length > 0 && details.trim().length < 10 ? `${10 - details.trim().length} more to go` : ""}</span>
            <span>{details.length} / 800</span>
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <span id="topicLabel" className="text-[14px] font-bold">Topic <span className="font-normal text-muted">(required, pick one)</span></span>
          <div role="group" aria-labelledby="topicLabel" className="flex flex-wrap gap-x-2">
            {choices.map((t) => (
              <Chip key={t.name} on={topic === t.name} onClick={() => setManual(topic === t.name ? null : t.name)}>{t.name}</Chip>
            ))}
          </div>
        </div>

        <button role="switch" aria-checked={anon} onClick={() => setAnon(!anon)}
          className="flex w-full items-center gap-3 rounded-[18px] border border-line-soft bg-surface px-4 py-3.5 text-left">
          <span className="flex flex-1 flex-col gap-0.5">
            <b className="text-[15px]">Ask anonymously</b>
            <span className="text-[13px] text-muted">Your name and photo are hidden. People who answer still show their names.</span>
          </span>
          <span aria-hidden="true" className={`relative h-[30px] w-[50px] flex-none rounded-full transition-colors ${anon ? "bg-green" : "bg-line"}`}>
            <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-surface shadow transition-all ${anon ? "left-[23px]" : "left-[3px]"}`} />
          </span>
        </button>

        <div className="flex flex-col gap-1 text-[13px] text-muted">
          <span>Visible to people around {area}</span>
          <span>Posting as <b className="text-ink">{anon ? "Anonymous" : name}</b></span>
        </div>
      </main>

      <div className="flex flex-col gap-2 bg-ground px-4 pb-6 pt-3">
        <button onClick={post} disabled={!ready || posting} className="flex h-12 items-center justify-center rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">Post question</button>
        <span className="text-center text-[12px] text-muted">
          {missing.length ? `Still needed: ${missing.join(", ")}.` : "Be kind, and keep phone numbers and addresses out of questions."}
        </span>
      </div>
      {toastNode}
    </div>
  );
}
