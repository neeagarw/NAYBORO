"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { useToast, signPhotosClient, TONE_CLASS, PlusIcon, ChipRow, Chip, SearchIcon } from "@/components/ui";
import { UI } from "@/config/app";
import { eventGroupOf, isThisWeekendEvent, type EventGroup } from "@/lib/event-time";
import { EVENT_CATEGORIES, type EventCategory } from "@/config/app";
import { eventCategory } from "@/lib/event-icon";
import { EventRow, useLeavingPanel } from "./EventCard";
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

export function ExploreClient({ chipTopics, initialTab, initialEChip = "All", initialECat = null, metro = "", questions: firstQs, answers: firstAns, events, photos: firstPhotos, topics, tz, roots, rootsInterest }: {
  /** Topics that have questions for this person: only those get a chip. */
  chipTopics: string[]; initialTab: "q" | "e"; initialEChip?: string; initialECat?: string | null; metro?: string; questions: Question[]; answers: Answer[]; events: Event[]; photos: Record<string, string>;
  topics: TopicCfg[]; tz: string; roots: Roots | null; rootsInterest: Record<string, string>;
}) {
  const toneOf = (name: string) => TONE_CLASS[topics.find((t) => t.name === name)?.tone ?? "grey"];
  const [questions, setQuestions] = useState(firstQs);
  const [answers, setAnswers] = useState(firstAns);
  const [photos, setPhotos] = useState(firstPhotos);
  const [moreQs, setMoreQs] = useState(firstQs.length === UI.questionsPage);
  const [loadingQs, setLoadingQs] = useState(false);
  const [toast, toastNode] = useToast();
  const [tab, setTab] = useState(initialTab);
  // The Ask button steps out of the way while scrolling down (it used to sit on cards' titles and Share), and comes
  // back on the way up or at the top (Dec 19 review).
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
      p_topic: chipName === "All" ? null : chipName,
      p_unanswered: false, p_before: before ?? null, p_limit: UI.questionsPage,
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
  }

  useEffect(() => {
    // A confirmation left by the screen we came from (e.g. "Question posted" after asking).
    try { const f = sessionStorage.getItem("nayboro.flash"); if (f) { sessionStorage.removeItem("nayboro.flash"); toast(f); } } catch { /* storage blocked */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when the screen is shown, not on every toast change
  }, []);

  // Events filters (design handoff v3, Dec 13): two chip rows that combine. Row 1, when and where (one at a
  // time): All, This weekend, Near me (cities close to yours, worked out in the database, never a distance),
  // Free, Saved. Row 2, category chips with their icon; tap again to clear. Only categories that have events.
  const eChips = ["All", "This weekend", "Near me", "Free", "Saved"];
  const isFree = (e: Event) => (e.price_label ?? "").trim().toLowerCase() === "free" || e.free === "yes";
  const cats = (Object.keys(EVENT_CATEGORIES) as EventCategory[]).filter((c) => events.some((e) => eventCategory(e) === c));
  const [eCat, setECat] = useState<EventCategory | null>(initialECat && cats.includes(initialECat as EventCategory) ? initialECat as EventCategory : null);
  // The filters live in the address, so a reload or a copied link reopens the same results.
  const eventsUrl = (chip: string, cat: EventCategory | null = eCat) => {
    const q = new URLSearchParams({ tab: "events" });
    if (chip !== "All") q.set("chip", chip);
    if (cat) q.set("cat", cat);
    return `/explore?${q}`;
  };
  useEffect(() => {
    if (tab === "e") window.history.replaceState(null, "", eventsUrl(eChip, eCat));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- eventsUrl only reads these two
  }, [tab, eChip, eCat]);
  const eList = events.filter((e) => (!eCat || eventCategory(e) === eCat) && (eChip === "All"
    || (eChip === "This weekend" ? isThisWeekendEvent(e, tz) : eChip === "Near me" ? !!e.near_me : eChip === "Free" ? isFree(e) : eChip === "Saved" ? liked.includes(e.id) : true)));
  // Grouped under where each event starts (Today, Tomorrow, This weekend, Next week, months; "On now" first).
  const eGroups = (() => {
    const out: { g: EventGroup; items: Event[] }[] = [];
    for (const e of eList) {
      const g = eventGroupOf(e, tz);
      const hit = out.find((x) => x.g.key === g.key);
      if (hit) hit.items.push(e); else out.push({ g, items: [e] });
    }
    return out.sort((a, b) => (a.g.key === "now" ? -1 : b.g.key === "now" ? 1 : 0));
  })();
  const leaving = useLeavingPanel();

  function switchTab(t: "q" | "e") {
    setTab(t);
    // Update the address without a server round trip (no reload flash); Next keeps it in sync.
    window.history.replaceState(null, "", t === "e" ? eventsUrl(eChip) : "/explore");
  }
  const act = useQuestionActions({
    setAnswers, toast,
    onHidden: (q) => setQuestions((list) => list.filter((x) => x.id !== q.id)),
    onEdited: (q) => setQuestions((list) => list.map((x) => (x.id === q.id ? q : x))),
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
      <div className="flex flex-col gap-3 px-4 pb-2">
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
              className={`h-11 rounded-[13px] text-[15px] font-semibold ${tab === t ? "bg-surface text-ink shadow-sm" : "text-muted"}`}>
              {t === "q" ? "Questions" : "Events"}
            </button>
          ))}
        </div>
        {tab === "q" && (
          <div className="flex gap-2.5">
            <Link href="/explore/search" className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-[16px] border border-line bg-surface px-4 text-[15px] text-muted">
              <SearchIcon />Search questions
            </Link>
            {/* Laptops: asking sits next to searching (phones keep the floating Ask button). */}
            <Link href="/explore/ask" className="hidden h-11 flex-none items-center gap-1.5 rounded-[16px] bg-green px-4 text-[14px] font-bold text-white"><PlusIcon />Ask a question</Link>
          </div>
        )}
        <ChipRow label={tab === "q" ? "Filter questions" : "Filter events"} wrapClass="-mx-4" className="px-4">
          {tab === "q"
            ? ["All", ...topics.map((t) => t.name).filter((n) => chipTopics.includes(n) || n === qChip)].map((n) => (
                <Chip key={n} on={qChip === n} onClick={() => pickChip(n)}>
                  {n}
                </Chip>
              ))
            : <>
                {eChips.map((n) => (
                  <Chip key={n} on={eChip === n} onClick={() => setEChip(n)}>{n === "Saved" && liked.length ? `Saved · ${liked.length}` : n}</Chip>
                ))}
              </>}
        </ChipRow>
        {tab === "e" && cats.length > 1 && (
          <ChipRow label="Event categories" wrapClass="-mx-4 -mt-3" className="px-4">
            {cats.map((c) => {
              const on = eCat === c;
              return (
                <button key={c} type="button" aria-pressed={on} onClick={() => setECat(on ? null : c)} className="flex h-11 flex-none items-center">
                  <span className={`inline-flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-full border pl-2.5 pr-3.5 text-[13px] font-semibold text-ink ${on ? "border-green bg-green-tint" : "border-line bg-surface"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- small static icon from /public */}
                    <img src={`/event-icons/${EVENT_CATEGORIES[c].icon}.svg`} alt="" width={18} height={18} />{EVENT_CATEGORIES[c].chip}
                  </span>
                </button>
              );
            })}
          </ChipRow>
        )}
      </div>

      <main ref={mainRef} id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className={`flex flex-1 flex-col gap-3 px-4 pb-[132px] pt-1.5 ${tab === "q" ? "" : ""}`}>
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
                  {qChip === "All" ? "No questions here yet. Be the first to ask."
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
              <QuestionCard key={q.id} q={q} answers={byQ[q.id] ?? []} photos={photos} tone={toneOf(q.topic)} act={act} />
            ))}
            {loadingQs && (
              <div role="status" aria-label="Loading questions" className="late flex flex-col gap-3 rounded-[22px] border border-line-soft bg-surface p-[18px]">
                <span className="flex items-center gap-2.5"><span className="h-9 w-9 animate-pulse rounded-full bg-line-soft motion-reduce:animate-none" /><span className="h-3.5 w-32 animate-pulse rounded bg-line-soft motion-reduce:animate-none" /></span>
                <span className="h-4 w-full animate-pulse rounded bg-line-soft motion-reduce:animate-none" /><span className="h-4 w-2/3 animate-pulse rounded bg-line-soft motion-reduce:animate-none" />
              </div>
            )}
            {moreQs && !loadingQs && (
              <button onClick={() => loadQs(qChip, questions[questions.length - 1]?.created_at)} className="h-11 rounded-2xl border-2 border-line bg-surface text-sm font-bold text-green">Load more questions</button>
            )}
          </>
        )}

        {tab === "e" && (
          <>
            {eGroups.map(({ g, items }, i) => (
              <section key={g.key} className="flex flex-col gap-2" aria-label={g.label}>
                <div className={`mx-1 flex min-h-11 items-center justify-between gap-2 ${i === 0 ? "-mt-2" : "mt-1"}`}>
                  <h3 className="m-0 whitespace-nowrap text-[15px] font-bold">{g.label}{g.range && <span className="font-normal text-muted"> · {g.range}</span>}</h3>
                  {i === 0 && (
                    <button onClick={leaving.openAbout} className="inline-flex min-h-11 flex-none items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold text-muted">
                      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg><span>About<span className="max-[379px]:sr-only"> these events</span></span>
                    </button>
                  )}
                </div>
                <div className="flex flex-col divide-y divide-line-soft overflow-hidden rounded-[18px] border border-line bg-surface">
                  {items.map((e) => {
                    const on = liked.includes(e.id);
                    const n = e.interested_count != null ? e.interested_count + (on && !e.i_am_interested ? 1 : !on && e.i_am_interested ? -1 : 0) : null;
                    // Counts only, never names; never a count below 5 (rule 4).
                    const interest = rootsInterest[e.id] ?? (n != null && n >= 5 ? `${n} interested` : "");
                    return <EventRow key={e.id} e={e} tz={tz} saved={on} interest={interest} onToggle={() => toggleInterest(e)} />;
                  })}
                </div>
              </section>
            ))}
            {eList.length === 0 && (
              <div className="flex flex-col items-center gap-3 px-2.5 py-8 text-center text-sm text-muted">
                <p>{eCat && eChip === "All" ? `No ${EVENT_CATEGORIES[eCat].label.toLowerCase()} events listed right now.`
                  : eChip === "Saved" ? "Nothing saved yet. Tap the bookmark on an event to keep it here."
                  : eChip === "This weekend" ? "No events this weekend yet."
                  : eChip === "Near me" ? `Nothing listed close to you right now. All shows events across ${metro || "your area"}.`
                  : eChip === "Free" ? "No free events listed right now."
                  : "No events listed yet. Our team picks local events and adds them here. Know one? Suggest it below."}</p>
                {(eChip !== "All" || eCat) && <button onClick={() => { setEChip("All"); setECat(null); }} className="inline-flex min-h-11 items-center font-bold text-green underline underline-offset-2">See all events</button>}
              </div>
            )}
            <div className="flex items-center gap-3 rounded-[18px] bg-green-tint p-3.5 text-[12px] leading-[1.45]">
              <span className="flex-1"><b>Know an event we should list?</b> Local organizers run these. We update the list every few days.</span>
              <Link href="/help?topic=event" className="inline-flex h-11 flex-none items-center rounded-[14px] bg-white px-4 text-sm font-bold text-green">Suggest an event</Link>
            </div>
          </>
        )}
      </main>

      {leaving.panel}
      {tab === "q" && qList.length > 0 && (
        <Link href="/explore/ask" aria-label="Ask a question" aria-hidden={compactAsk || undefined} tabIndex={compactAsk ? -1 : undefined}
          className={`pointer-coarse:[body:has(:is(textarea,input:not([type=checkbox],[type=radio],[type=range])):focus)_&]:hidden absolute bottom-[calc(76px+env(safe-area-inset-bottom))] right-5 z-[2] flex h-12 items-center justify-center gap-2 overflow-hidden rounded-full bg-green text-base font-bold text-white shadow-[0_8px_20px_rgba(30,107,74,.35)] w-[112px] pl-[16px] pr-[20px] transition-[transform,opacity] duration-200 motion-reduce:transition-none ${compactAsk ? "pointer-events-none translate-y-[140%] opacity-0" : ""}`}>
          <PlusIcon /><span className="whitespace-nowrap">Ask</span>
        </Link>
      )}

      {act.sheets}
      {toastNode}
    </>
  );
}
