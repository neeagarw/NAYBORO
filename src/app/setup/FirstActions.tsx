"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getClient } from "@/lib/supabase/client";
import { REF_KEY } from "@/config/app";

// The screen right after sign-up (Dec 19 review): one first action instead of a static profile card.
// Say hi to someone from home (People's own ranking and privacy), answer one question, or invite one hometown friend
// with your personal link. It also makes the one promise that brings people back while Nayboro is still small.

type P = { id: string; display_name: string; area_name: string; shown_root: string | null; roots_match: string | null; shared_interests: string[] };
type Q = { id: string; body: string; topic: string; answer_count: number };
type Data = { people: P[]; question: Q | null; invite_code: string; region: string | null; city: string | null };

const noSubscribe = () => () => {};

/** "Both from Gujarat · Cricket", the same reasons People shows. */
function why(p: P) {
  const out: string[] = [];
  if (p.roots_match?.startsWith("city:")) out.push(`Both from ${p.roots_match.slice(5)}`);
  else if (p.roots_match?.startsWith("region:")) out.push(`Both from ${p.roots_match.slice(7)}`);
  if (p.shared_interests[0]) out.push(`also likes ${p.shared_interests[0].toLowerCase()}`);
  return out.join(" · ");
}

export function FirstActions({ first, inviteBase }: { first: string; inviteBase: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(noSubscribe, () => location.origin, () => "");

  useEffect(() => {
    let live = true;
    (async () => {
      const sb = getClient();
      // Whoever invited them (their personal link, kept since the landing page) gets the credit, once.
      let ref: string | null = null;
      try { ref = localStorage.getItem(REF_KEY); } catch { /* private mode */ }
      if (ref) { await sb.rpc("claim_invite", { p_code: ref }); try { localStorage.removeItem(REF_KEY); } catch { /* ignore */ } }
      const { data, error } = await sb.rpc("first_actions");
      if (!live) return;
      if (error || !data) setFailed(true); else setD(data as Data);
    })();
    return () => { live = false; };
  }, []);

  const region = d?.region ?? "home";
  const city = d?.city ?? "you";
  const link = d ? `${inviteBase || origin}/r/${d.invite_code}` : "";
  const text = `I just joined Nayboro to meet people from ${region} around here. Join me: ${link}`;
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* press and hold the link instead */ }
  }
  async function share() {
    if (!("share" in navigator)) return copy();
    try { await navigator.share({ title: "Nayboro", text, url: link }); } catch { /* closed */ }
  }

  return (
    <div className="flex w-full flex-col gap-4 text-left">
      <div>
        <h1 className="m-0 font-display text-[24px] font-extrabold leading-[1.05] tracking-[-0.5px]">You&apos;re in, {first.trim() || "friend"}!</h1>
        <p className="mt-2 rounded-2xl bg-green-tint px-3.5 py-3 text-[14px] font-semibold leading-snug text-green">
          We&apos;ll email you when someone from {region} joins near {city}, or when your question gets an answer.
        </p>
        <p className="mt-3 text-[14px] text-muted">Start with one thing:</p>
      </div>

      {!d && !failed && <div aria-busy="true" className="h-40 animate-pulse rounded-3xl bg-line-soft" />}

      {d && (
        <>
          <section aria-labelledby="fa-hi" className="flex flex-col gap-2 rounded-3xl border border-line-soft bg-surface p-4">
            <h2 id="fa-hi" className="m-0 text-[15px] font-bold">Say hi to someone from home</h2>
            {d.people.length === 0 && <p className="m-0 text-[13px] text-muted">You&apos;re one of the first here. Invite a friend below, and we&apos;ll email you as people from {region} join.</p>}
            {d.people.map((p) => (
              <Link key={p.id} href={`/p/${p.id}`} className="flex min-h-11 items-center gap-3 rounded-2xl py-1">
                <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-orange-tint font-display text-[15px] font-extrabold text-ink">{p.display_name[0]?.toUpperCase()}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[14px]">{p.display_name}</b>
                  <span className="truncate text-[12px] text-muted">{[p.shown_root && `From ${p.shown_root}`, p.area_name].filter(Boolean).join(" · ")}</span>
                  {why(p) && <span className="truncate text-[12px] font-semibold text-green">{why(p)}</span>}
                </span>
                <span className="rounded-xl bg-green-tint px-3 py-2 text-[13px] font-bold text-green">Say hi</span>
              </Link>
            ))}
          </section>

          {d.question && (
            <section aria-labelledby="fa-q" className="flex flex-col gap-2 rounded-3xl border border-line-soft bg-surface p-4">
              <h2 id="fa-q" className="m-0 text-[15px] font-bold">Answer a question</h2>
              <p className="m-0 text-[14px] leading-snug">{d.question.body}</p>
              <span className="text-[12px] text-muted">{d.question.topic} · {d.question.answer_count === 0 ? "No answers yet" : `${d.question.answer_count} ${d.question.answer_count === 1 ? "answer" : "answers"}`}</span>
              <Link href={`/explore/q/${d.question.id}`} className="flex h-11 items-center justify-center rounded-xl bg-green-tint text-[13px] font-bold text-green">Answer it</Link>
            </section>
          )}

          <section aria-labelledby="fa-inv" className="flex flex-col gap-2 rounded-3xl border border-line-soft bg-surface p-4">
            <h2 id="fa-inv" className="m-0 text-[15px] font-bold">Invite a friend from {region}</h2>
            <p className="m-0 text-[13px] text-muted">Nayboro is new. Your personal link brings them straight here.</p>
            <span className="break-all rounded-xl bg-line-soft px-3 py-2 text-[13px]">{link}</span>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={copy} className="h-11 rounded-xl border-2 border-line bg-surface text-[13px] font-bold">{copied ? "Copied" : "Copy link"}</button>
              <button type="button" onClick={share} className="h-11 rounded-xl bg-green text-[13px] font-bold text-white">Share</button>
            </div>
            {copied && <span role="status" className="text-[12px] font-semibold text-green">Link copied</span>}
          </section>
        </>
      )}
      {failed && <p role="alert" className="text-[13px] text-muted">We couldn&apos;t load suggestions. Open People to see who&apos;s near you.</p>}
    </div>
  );
}
