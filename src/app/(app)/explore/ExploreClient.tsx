"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { useToast, signPhotosClient, TONE_CLASS, PlusIcon, ChipRow, Chip, SearchIcon, Sheet } from "@/components/ui";
import { UI } from "@/config/app";
import { isNext7Days, eventGroup, localMidnight, fmtIn } from "@/lib/time";
import { EventCard, useLeavingPanel } from "./EventCard";
import { EVENT_KIND_ORDER } from "@/config/app";
import { RootsCard, type Roots } from "./RootsCard";

import { QuestionCard, useQuestionActions, type Question, type Answer } from "./QuestionCard";
export type { Question, Answer };
export type Event = { id: string; title: string; starts_at: string; ends_at: string | null; place_name: string; price_label: string; kind: string; host_name: string; url: string; interested_count: number | null; i_am_interested: boolean;
  time_label: string | null; city: string | null; free: string | null; icon: string | null;
  link_kind?: "organizer" | "tickets" | "guide"; address?: string | null;
  /** Within your metro's "near" distance of your city (true/false only; no distance leaves the database). */
  near_me?: boolean };

export type TopicCfg = { name: string; tone: string };

// Each list load gets a number; a reply that arrives after a newer request started is ignored.
let loadSeq = 0;

export function ExploreClient({ chipTopics, initialTab, initialEChip = "All", initialEKind = null, metro = "", questions: firstQs, answers: firstAns, events, photos: firstPhotos, topics, tz, unanswered: firstUnanswered, roots, rootsInterest }: {
  /** Topics that have questions for this person: only those get a chip. */
  chipTopics: string[]; initialTab: "q" | "e"; initialEChip?: string; initialEKind?: string | null; metro?: string; questions: Question[]; answers: Answer[]; events: Event[]; photos: Record<string, string>;
  topics: TopicCfg[]; tz: string; unanswered: number; roots: Roots | null; rootsInterest: Record<string, string>;
}) {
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

  // Kind chips in a fixed order (then any others), only for kinds that have events.
  const kinds = [...new Set(events.map((e) => e.kind))].sort((a, b) => (EVENT_KIND_ORDER.indexOf(a) + 1 || 99) - (EVENT_KIND_ORDER.indexOf(b) + 1 || 99));
  // Four filters stay in view (your saved events too); the kinds live in one Category menu.
  // "Near me" (design, Dec 10; it replaced "Free"): events in cities close to yours, worked out in the database.
  const eChips = ["All", "Near me", "Next 7 days", "Interested"];
  // "Dec 4–10": the days "Next 7 days" covers, in the metro's time zone.
  const weekRange = (() => {
    const d = (n: number) => new Date(localMidnight(tz, n) + 12 * 3_600_000).toISOString();
    const a = fmtIn(d(0), tz, { month: "short", day: "numeric" }), b = fmtIn(d(6), tz, { month: "short", day: "numeric" });
    return a.split(" ")[0] === b.split(" ")[0] ? `${a}\u2013${b.split(" ")[1]}` : `${a} \u2013 ${b}`;
  })();
  const [eKind, setEKind] = useState<string | null>(initialEKind);
  // The filters live in the address, so a reload or a copied link reopens the same results.
  const eventsUrl = (chip: string, kind: string | null) => {
    const q = new URLSearchParams({ tab: "events" });
    if (chip !== "All") q.set("chip", chip);
    if (kind) q.set("cat", kind);
    return `/explore?${q}`;
  };
  useEffect(() => {
    if (tab === "e") window.history.replaceState(null, "", eventsUrl(eChip, eKind));
  }, [tab, eChip, eKind]);
  const [kindMenu, setKindMenu] = useState(false);
  const eList = events.filter((e) =>
    (eChip === "All" || (eChip === "Next 7 days" ? isNext7Days(e.starts_at, e.ends_at, tz) : eChip === "Near me" ? !!e.near_me : eChip === "Interested" ? liked.includes(e.id) : true))
    && (!eKind || e.kind === eKind));
  const leaving = useLeavingPanel();

  function switchTab(t: "q" | "e") {
    setTab(t);
    // Update the address without a server round trip (no reload flash); Next keeps it in sync.
    window.history.replaceState(null, "", t === "e" ? eventsUrl(eChip, eKind) : "/explore");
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
    const me = (await sb.auth.getSession()).data.session!.user.id;
    if (on) await sb.from("event_interest").delete().eq("event_id", e.id).eq("profile_id", me);
    else await sb.from("event_interest").insert({ event_id: e.id, profile_id: me });
  }


  return (
    <>
      <div className="flex flex-col gap-3 px-5 pb-2">
        {/* Questions | Events (segmented switch) */}
        <div role="tablist" aria-label="Explore" className="grid grid-cols-2 rounded-[16px] bg-line-soft p-1"
          onKeyDown={(ev) => {
            // Arrow keys move between the two tabs (one Tab stop for the whole list), Home/End jump to the ends.
            const to = ev.key === "ArrowRight" || ev.key === "End" ? "e" : ev.key === "ArrowLeft" || ev.key === "Home" ? "q" : null;
            if (!to) return;
            ev.preventDefault(); switchTab(to);
            document.getElementById(`tab-${to}`)?.focus();
          }}>
          {(["q", "e"] as const).map((t) => (
            <button key={t} id={`tab-${t}`} role="tab" aria-selected={tab === t} aria-controls={`panel-${t}`} tabIndex={tab === t ? 0 : -1} onClick={() => switchTab(t)}
              className={`h-11 rounded-[13px] text-[16px] font-semibold ${tab === t ? "bg-surface text-ink shadow-sm" : "text-muted"}`}>
              {t === "q" ? "Questions" : "Events"}
            </button>
          ))}
        </div>
        {tab === "q" && (
          <div className="flex gap-2.5">
            <Link href="/explore/search" className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-[16px] border border-line bg-surface px-4 text-[16px] text-muted">
              <SearchIcon />Search questions
            </Link>
            {/* Laptops: asking sits next to searching (phones keep the floating Ask button). */}
            <Link href="/explore/ask" className="hidden h-12 flex-none items-center gap-1.5 rounded-[16px] bg-green px-4 text-[15px] font-bold text-white"><PlusIcon />Ask a question</Link>
          </div>
        )}
        {tab === "e" && metro && <h2 className="m-0 text-[20px] font-extrabold">Events near {metro}</h2>}
        <ChipRow label={tab === "q" ? "Filter questions" : "Filter events"} wrapClass={`-mx-5 ${tab === "q" ? "" : ""}`} className="px-5">
          {tab === "q"
            ? ["All", "Unanswered", ...topics.map((t) => t.name).filter((n) => chipTopics.includes(n) || n === qChip)].map((n) => (
                <Chip key={n} on={qChip === n} onClick={() => pickChip(n)}>
                  {n}{n === "Unanswered" && unanswered > 0 && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-[5px] text-xs ${qChip === n ? "bg-surface text-green" : "bg-orange-tint text-orange-text"}`}>{unanswered}</span>}
                </Chip>
              ))
            : <>
                {eChips.map((n) => (
                  <Chip key={n} on={eChip === n && !(n === "All" && eKind)} onClick={() => { setEChip(n); if (n === "All") setEKind(null); }}>{n === "Interested" && liked.length ? `Interested · ${liked.length}` : n}</Chip>
                ))}
                {kinds.length > 0 && (
                  <button type="button" aria-haspopup="dialog" aria-pressed={!!eKind} onClick={() => setKindMenu(true)} className="group flex h-11 flex-none items-center">
                    <span className={`inline-flex h-[34px] items-center gap-1 whitespace-nowrap rounded-full border px-3.5 text-[14px] font-semibold ${eKind ? "border-green bg-green text-white" : "border-line bg-surface text-ink"}`}>
                      {eKind ?? "Category"}<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                    </span>
                  </button>
                )}
              </>}
        </ChipRow>
      </div>

      <main ref={mainRef} id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className={`flex flex-1 flex-col gap-3.5 px-5 pb-[132px] pt-1.5 ${tab === "q" ? "" : ""}`}>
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
              <div role="status" aria-label="Loading questions" className="late flex flex-col gap-3 rounded-[22px] border border-line-soft bg-surface p-[18px]">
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
            {([["week", "Next 7 days"], ["now", "On now"], ["later", "Coming up"]] as const).map(([key, g]) => {
              const part = eList.filter((e) => eventGroup(e.starts_at, e.ends_at, tz) === key);
              if (!part.length) return null;
              const first = ["week", "now", "later"].find((k) => eList.some((e) => eventGroup(e.starts_at, e.ends_at, tz) === k)) === key;
              return (
                <section key={g} className="flex flex-col gap-3.5">
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[18px] font-bold">{g}{key === "week" && <span className="font-semibold text-muted"> · {weekRange}</span>}</h3>
                    {first ? (
                      <button onClick={leaving.openAbout} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-muted">
                        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>About these events
                      </button>
                    ) : null}
                  </div>
                  <div className="grid gap-3.5">
                  {part.map((e) => {
                    const on = liked.includes(e.id);
                    const n = e.interested_count != null ? e.interested_count + (on && !e.i_am_interested ? 1 : !on && e.i_am_interested ? -1 : 0) : null;
                    // Counts only, never names; never a count below 5.
                    const line = rootsInterest[e.id] ?? (n != null && n >= 5 ? `${n} near you interested` : "");
                    return <EventCard key={e.id} e={e} tz={tz} on={on} interestLine={line} onToggle={() => toggleInterest(e)} onOpen={leaving.onOpen} />;
                  })}
                  </div>
                </section>
              );
            })}
            {eList.length === 0 && (
              <div className="flex flex-col items-center gap-3 px-2.5 py-8 text-center text-sm text-muted">
                <p>{eKind ? `No ${eKind} events${eChip === "All" ? "" : " with this filter"} right now.` : eChip === "Interested" ? "You haven\u2019t marked any events yet. Tap \u201cI\u2019m interested\u201d on one you like."
                  : eChip === "Next 7 days" ? "Nothing listed for the next 7 days yet. New events are added every few days."
                  : eChip === "Near me" ? `Nothing listed close to you right now. Try All to see events across ${metro || "your area"}.`
                  : eChip === "All" ? "No events listed yet. Our team picks local events and adds them here. Know one? Suggest it below."
                  : `No ${eChip.toLowerCase()} events listed right now.`}</p>
                {(eChip !== "All" || eKind) && <button onClick={() => { setEChip("All"); setEKind(null); }} className="flex min-h-11 items-center rounded-[14px] border border-line bg-surface px-4 font-bold text-green">See all events</button>}
              </div>
            )}
            <div className="flex items-center gap-3 rounded-[18px] bg-green-tint p-3.5 text-[13px] leading-[1.45]">
              <span className="flex-1"><b>Know an event we should list?</b> Local organizers run these. We update the list every few days.</span>
              <Link href="/help?topic=event" className="inline-flex h-11 flex-none items-center rounded-[14px] bg-white px-4 text-sm font-bold text-green">Suggest an event</Link>
            </div>
          </>
        )}
      </main>

      {leaving.panel}
      <Sheet open={kindMenu} onClose={() => setKindMenu(false)} label="Category" title="Category">
        <div role="radiogroup" aria-label="Category" className="flex flex-col">
          {[null, ...kinds].map((k) => (
            <button key={k ?? "all"} role="radio" aria-checked={eKind === k} onClick={() => { setEKind(k); setKindMenu(false); }}
              className="flex min-h-12 items-center justify-between border-b border-line-soft text-left text-[16px] last:border-b-0">
              <span className={eKind === k ? "font-bold text-green" : ""}>{k ?? "All categories"}</span>
              <span className="text-[13px] text-muted">{events.filter((e) => !k || e.kind === k).length}</span>
            </button>
          ))}
        </div>
      </Sheet>
      {tab === "q" && qList.length > 0 && (
        <Link href="/explore/ask" aria-label="Ask a question"
          className={`absolute bottom-[92px] right-5 z-[2] flex h-14 items-center justify-center gap-2 overflow-hidden rounded-full bg-green text-base font-bold text-white shadow-[0_8px_20px_rgba(30,107,74,.35)] transition-[width,padding] duration-200 motion-reduce:transition-none ${compactAsk ? "w-14 px-0" : "w-[112px] pl-[16px] pr-[20px]"}`}>
          <PlusIcon /><span className={compactAsk ? "sr-only" : "whitespace-nowrap"}>Ask</span>
        </Link>
      )}

      {act.sheets}
      {toastNode}
    </>
  );
}
