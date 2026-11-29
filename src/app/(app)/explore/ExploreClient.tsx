"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { Tag, useToast, signPhotosClient, TONE_CLASS, PlusIcon, PinIcon, ClockIcon, ExternalIcon, ChipRow, Chip, SearchIcon } from "@/components/ui";
import { UI } from "@/config/app";
import { fmtIn, isThisWeekend } from "@/lib/time";
import { RootsCard, type Roots } from "./RootsCard";

import { QuestionCard, useQuestionActions, type Question, type Answer } from "./QuestionCard";
export type { Question, Answer };
export type Event = { id: string; title: string; starts_at: string; ends_at: string | null; place_name: string; price_label: string; kind: string; host_name: string; url: string; interested_count: number | null; i_am_interested: boolean };

export type TopicCfg = { name: string; tone: string };

// Each list load gets a number; a reply that arrives after a newer request started is ignored.
let loadSeq = 0;

export function ExploreClient({ chipTopics, initialTab, initialEChip = "All", questions: firstQs, answers: firstAns, events, photos: firstPhotos, topics, tz, unanswered: firstUnanswered, roots, rootsInterest }: {
  /** Topics that have questions for this person: only those get a chip. */
  chipTopics: string[]; initialTab: "q" | "e"; initialEChip?: string; questions: Question[]; answers: Answer[]; events: Event[]; photos: Record<string, string>;
  topics: TopicCfg[]; tz: string; unanswered: number; roots: Roots | null; rootsInterest: Record<string, string>;
}) {
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => fmtIn(iso, tz, o);
  const timeRange = (e: Event) => {
    const t = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit" });
    return e.ends_at ? `${t(e.starts_at)} to ${t(e.ends_at)}` : t(e.starts_at);
  };
  const toneOf = (name: string) => TONE_CLASS[topics.find((t) => t.name === name)?.tone ?? "grey"];
  const [questions, setQuestions] = useState(firstQs);
  const [answers, setAnswers] = useState(firstAns);
  const [photos, setPhotos] = useState(firstPhotos);
  const [moreQs, setMoreQs] = useState(firstQs.length === UI.questionsPage);
  const [loadingQs, setLoadingQs] = useState(false);
  const [toast, toastNode] = useToast();
  const [tab, setTab] = useState(initialTab);
  // The Ask button shrinks to a round "+" while scrolling down (covers less), and opens up again on the way up.
  const mainRef = useRef<HTMLElement>(null);
  const [compactAsk, setCompactAsk] = useState(false);
  useEffect(() => {
    const box = mainRef.current?.parentElement;
    if (!box) return;
    let last = box.scrollTop;
    const onScroll = () => {
      const y = box.scrollTop;
      if (Math.abs(y - last) < 8) return;
      setCompactAsk(y > last && y > 40);
      last = y;
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => box.removeEventListener("scroll", onScroll);
  }, []);
  const [qChip, setQChip] = useState("All");
  const [loadFailed, setLoadFailed] = useState(false);
  const [eChip, setEChip] = useState(initialEChip);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [liked, setLiked] = useState<string[]>(events.filter((e) => e.i_am_interested).map((e) => e.id));

  const byQ = useMemo(() => {
    const m: Record<string, Answer[]> = {};
    for (const a of answers) (m[a.question_id] ??= []).push(a);
    return m;
  }, [answers]);
  const qList = questions;


  /** Loads a page of questions (and their answers) for the chosen chip; `before` = load more. */
  async function loadQs(chipName: string, before?: string) {
    const id = ++loadSeq;
    setLoadingQs(true);
    setLoadFailed(false);
    const sb = getClient();
    const args = {
      p_topic: chipName === "All" || chipName === "Unanswered" ? null : chipName,
      p_unanswered: chipName === "Unanswered", p_before: before ?? null, p_limit: UI.questionsPage,
    };
    // One retry; a failure is never shown as "No questions about X yet" (that would be a lie).
    let res = await sb.rpc("questions_for_me", args);
    if (res.error) res = await sb.rpc("questions_for_me", args);
    if (id !== loadSeq) return;
    if (res.error) { console.error("questions_for_me", res.error.message); setLoadingQs(false); setLoadFailed(true); return; }
    const qs = (res.data ?? []) as Question[];
    const ansRes = qs.length ? await sb.rpc("answers_for", { qids: qs.map((q) => q.id) }) : { data: [], error: null };
    if (id !== loadSeq) return;
    if (ansRes.error) console.error("answers_for", ansRes.error.message);
    const ans = ansRes.data;
    const signed = await signPhotosClient([...((ans ?? []) as Answer[]).map((a) => a.photo_path), ...qs.map((q) => q.author_photo)]);
    setPhotos((p) => ({ ...p, ...signed }));
    setQuestions((prev) => (before ? [...prev, ...qs] : qs));
    setAnswers((prev) => (before ? [...prev, ...((ans ?? []) as Answer[])] : ((ans ?? []) as Answer[])));
    setMoreQs(qs.length === UI.questionsPage);
    setLoadingQs(false);
  }
  // Always fetch fresh: the first page from the server may be out of date after answering or asking.
  function pickChip(n: string) {
    setQChip(n);
    setQuestions([]); setAnswers([]);
    loadQs(n);
    refreshUnanswered();
  }

  // The "Unanswered" badge: recount whenever this screen is shown again (Next.js keeps it alive between tabs)
  // and after any change, so it always agrees with the list.
  const [unanswered, setUnanswered] = useState(firstUnanswered);
  async function refreshUnanswered() {
    const { data } = await getClient().rpc("unanswered_count");
    if (typeof data === "number") setUnanswered(data);
  }
  useEffect(() => {
    // A confirmation left by the screen we came from (e.g. "Question posted" after asking).
    try { const f = sessionStorage.getItem("nayboro.flash"); if (f) { sessionStorage.removeItem("nayboro.flash"); toast(f); } } catch { /* storage blocked */ }
    refreshUnanswered();
    const onShow = () => { if (document.visibilityState === "visible") refreshUnanswered(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when the screen is shown, not on every toast change
  }, []);

  const kinds = [...new Set(events.map((e) => e.kind))];
  const eChips = ["All", "This weekend", "Free", "Interested", ...kinds];
  const eList = events.filter((e) =>
    eChip === "All" || (eChip === "This weekend" ? isThisWeekend(e.starts_at, tz) : eChip === "Free" ? e.price_label === "Free" : eChip === "Interested" ? liked.includes(e.id) : e.kind === eChip));

  function switchTab(t: "q" | "e") {
    setTab(t);
    // Update the address without a server round trip (no reload flash); Next keeps it in sync.
    window.history.replaceState(null, "", t === "e" ? "/explore?tab=events" : "/explore");
  }
  const act = useQuestionActions({
    setAnswers, toast,
    onHidden: (q) => setQuestions((list) => list.filter((x) => x.id !== q.id)),
    onEdited: (q) => setQuestions((list) => list.map((x) => (x.id === q.id ? q : x))),
    onAnswered: (qid) => { setOpen((o) => ({ ...o, [qid]: true })); refreshUnanswered(); },
  });
  async function toggleInterest(e: Event) {
    const on = liked.includes(e.id);
    setLiked((l) => (on ? l.filter((x) => x !== e.id) : [...l, e.id]));
    const sb = getClient();
    const me = (await sb.auth.getUser()).data.user!.id;
    if (on) await sb.from("event_interest").delete().eq("event_id", e.id).eq("profile_id", me);
    else await sb.from("event_interest").insert({ event_id: e.id, profile_id: me });
  }


  return (
    <>
      <div className="flex flex-col gap-3 px-5 pb-2">
        {/* Questions | Events (segmented switch) */}
        <div role="tablist" aria-label="Explore" className="grid grid-cols-2 rounded-[16px] bg-line-soft p-1">
          {(["q", "e"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => switchTab(t)}
              className={`h-11 rounded-[13px] text-[16px] font-semibold ${tab === t ? "bg-surface text-ink shadow-sm" : "text-muted"}`}>
              {t === "q" ? "Questions" : "Events"}
            </button>
          ))}
        </div>
        {tab === "q" && (
          <Link href="/explore/search" className="flex h-12 items-center gap-3 rounded-[16px] border border-line bg-surface px-4 text-[16px] text-muted">
            <SearchIcon />Search questions
          </Link>
        )}
        <ChipRow label={tab === "q" ? "Filter questions" : "Filter events"} wrapClass="-mx-5" className="px-5">
          {tab === "q"
            ? ["All", "Unanswered", ...topics.map((t) => t.name).filter((n) => chipTopics.includes(n) || n === qChip)].map((n) => (
                <Chip key={n} on={qChip === n} onClick={() => pickChip(n)}>
                  {n}{n === "Unanswered" && unanswered > 0 && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-[5px] text-xs ${qChip === n ? "bg-surface text-green" : "bg-orange-tint text-orange-text"}`}>{unanswered}</span>}
                </Chip>
              ))
            : eChips.map((n) => (
                <Chip key={n} on={eChip === n} onClick={() => setEChip(n)}>{n === "Interested" && liked.length ? `Interested · ${liked.length}` : n}</Chip>
              ))}
        </ChipRow>
      </div>

      <main ref={mainRef} className="flex flex-1 flex-col gap-3.5 px-5 pb-[132px] pt-1.5">
        {tab === "q" && (
          <>
            {roots && qChip === "All" && <RootsCard roots={roots} photos={firstPhotos} />}
            {loadFailed && !loadingQs && (
              <div role="alert" className="flex flex-col items-center gap-3 px-2.5 py-8 text-center text-sm text-muted">
                <p>Couldn&apos;t load questions. Check your connection and try again.</p>
                <button onClick={() => loadQs(qChip)} className="flex min-h-11 items-center rounded-[14px] border border-line bg-surface px-4 font-bold text-green">Try again</button>
              </div>
            )}
            {qList.length === 0 && !loadingQs && !loadFailed && (
              <div className="flex flex-col items-center gap-3 px-2.5 py-8 text-center text-sm text-muted">
                <p>
                  {qChip === "Unanswered" ? "Every question here has an answer. Nice!"
                    : qChip === "All" ? "No questions here yet. Be the first to ask."
                    : `No questions about ${qChip} yet. Be the first to ask.`}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Link href="/explore/ask" className="flex min-h-11 items-center gap-1.5 rounded-[14px] bg-green px-4 font-bold text-white"><PlusIcon />Ask a question</Link>
                  {qChip !== "All" && (
                    <button onClick={() => pickChip("All")} className="flex min-h-11 items-center rounded-[14px] border border-line bg-surface px-4 font-bold text-green">See all questions</button>
                  )}
                </div>
              </div>
            )}
            {qList.map((q) => (
              <QuestionCard key={q.id} q={q} answers={byQ[q.id] ?? []} photos={photos} tone={toneOf(q.topic)}
                expanded={!!open[q.id]} onToggle={() => setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))} act={act} />
            ))}
            {loadingQs && (
              <div role="status" aria-label="Loading questions" className="flex flex-col gap-3 rounded-[22px] border border-line-soft bg-surface p-[18px]">
                <span className="flex items-center gap-2.5"><span className="h-9 w-9 animate-pulse rounded-full bg-line-soft motion-reduce:animate-none" /><span className="h-3.5 w-32 animate-pulse rounded bg-line-soft motion-reduce:animate-none" /></span>
                <span className="h-4 w-full animate-pulse rounded bg-line-soft motion-reduce:animate-none" /><span className="h-4 w-2/3 animate-pulse rounded bg-line-soft motion-reduce:animate-none" />
              </div>
            )}
            {moreQs && !loadingQs && (
              <button onClick={() => loadQs(qChip, questions[questions.length - 1]?.created_at)} className="h-12 rounded-2xl border-2 border-line bg-surface text-sm font-bold text-green">Load more questions</button>
            )}
          </>
        )}

        {tab === "e" && (
          <>
            {["This weekend", "Coming up"].map((g) => {
              const part = eList.filter((e) => (g === "This weekend") === isThisWeekend(e.starts_at, tz));
              if (!part.length) return null;
              return (
                <section key={g} className="flex flex-col gap-3.5">
                  <h2 className="mt-1.5 text-[18px] font-bold">{g}</h2>
                  {part.map((e) => {
                    const on = liked.includes(e.id);
                    const n = e.interested_count != null ? e.interested_count + (on && !e.i_am_interested ? 1 : !on && e.i_am_interested ? -1 : 0) : null;
                    return (
                      <article key={e.id} className="flex flex-col gap-3 rounded-[22px] border border-line-soft bg-surface p-4">
                        <div className="flex gap-3.5">
                          <div aria-hidden="true" className="w-[60px] flex-none self-start overflow-hidden rounded-[14px] border border-line-soft text-center">
                            <b className="block bg-green-tint py-1 text-[12px] tracking-[1px] text-green">{fmt(e.starts_at, { month: "short" }).toUpperCase()}</b>
                            <i className="block pt-1 font-display text-[26px] font-extrabold not-italic leading-none">{fmt(e.starts_at, { day: "numeric" })}</i>
                            <small className="block pb-1.5 pt-1 text-[12px] font-bold text-muted">{fmt(e.starts_at, { weekday: "short" }).toUpperCase()}</small>
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <h3 className="m-0 text-[18px] font-bold leading-[1.3]">{e.title}</h3>
                            <span className="flex items-center gap-1.5 text-[14px] text-muted"><ClockIcon />{timeRange(e)}</span>
                            <span className="flex items-center gap-1.5 text-[14px] text-muted"><PinIcon size={15} />{e.place_name}</span>
                            <span className="flex flex-wrap gap-1.5 pt-1"><Tag tone={e.price_label === "Free" ? "green" : "orange"}>{e.price_label}</Tag><Tag tone="blue">{e.kind}</Tag></span>
                          </div>
                        </div>
                        {/* Counts only, never names; never a count below 5. */}
                        <span className="text-[14px] text-slate">{rootsInterest[e.id] ?? (n != null && n >= 5 ? `${n} people near you interested` : "Be one of the first to show interest")}</span>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button aria-pressed={on} onClick={() => toggleInterest(e)} className={`flex h-12 items-center justify-center rounded-[14px] border-2 border-green text-[15px] font-bold ${on ? "bg-green text-white" : "bg-surface text-green"}`}>{on ? "Interested" : "I'm interested"}</button>
                          <a href={e.url} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-1.5 rounded-[14px] border-2 border-line bg-surface text-[15px] font-bold">Event page<ExternalIcon /><span className="sr-only"> (opens in a new tab)</span></a>
                        </div>
                        <span className="text-[13px] text-muted">Hosted by {e.host_name} · Nayboro lists it, the organizer runs it</span>
                      </article>
                    );
                  })}
                </section>
              );
            })}
            {eList.length === 0 && (
              <div className="flex flex-col items-center gap-3 px-2.5 py-8 text-center text-sm text-muted">
                <p>{eChip === "Interested" ? "You haven\u2019t marked any events yet. Tap \u201cI\u2019m interested\u201d on one you like."
                  : eChip === "This weekend" ? "Nothing listed for this weekend yet. New events are added every few days."
                  : eChip === "Free" ? "No free events listed right now."
                  : eChip === "All" ? "No events listed yet. Our team picks local events and adds them here. Know one? Suggest it below."
                  : `No ${eChip.toLowerCase()} events listed right now.`}</p>
                {eChip !== "All" && <button onClick={() => setEChip("All")} className="flex min-h-11 items-center rounded-[14px] border border-line bg-surface px-4 font-bold text-green">See all events</button>}
              </div>
            )}
            <div className="flex items-center gap-3 rounded-[18px] bg-green-tint p-3.5 text-[13px] leading-[1.45]">
              <span className="flex-1"><b>Know an event we should list?</b> Local organizers run these. We update the list every few days.</span>
              <Link href="/help?topic=event" className="inline-flex h-11 flex-none items-center rounded-[14px] bg-white px-4 text-sm font-bold text-green">Suggest an event</Link>
            </div>
          </>
        )}
      </main>

      {tab === "q" && qList.length > 0 && (
        <Link href="/explore/ask" aria-label="Ask a question"
          className={`absolute bottom-[92px] right-5 z-[2] lg:bottom-6 flex h-14 items-center justify-center gap-2 overflow-hidden rounded-full bg-green text-base font-bold text-white shadow-[0_8px_20px_rgba(30,107,74,.35)] transition-[width,padding] duration-200 motion-reduce:transition-none ${compactAsk ? "w-14 px-0" : "w-[112px] pl-[16px] pr-[20px]"}`}>
          <PlusIcon /><span className={compactAsk ? "sr-only" : "whitespace-nowrap"}>Ask</span>
        </Link>
      )}

      {act.sheets}
      {toastNode}
    </>
  );
}
