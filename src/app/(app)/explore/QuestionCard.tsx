"use client";

import Link from "next/link";
import { useTeamIds } from "@/lib/team";
import { LinkText } from "@/components/LinkText";
import { useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { Avatar, Sheet, MenuItem, ago, friendly, MaskIcon, MoreIcon, ThumbIcon, ArrowIcon, ChatIcon, ShareIcon, HeartIcon } from "@/components/ui";
import { useQuestionLike } from "@/lib/question-likes";
import { useReplies } from "@/lib/answer-replies";
import { REPORT_REASONS } from "@/config/app";
import { MentionBox, mentionedIds, useMentionCandidates, type MentionPerson } from "@/components/MentionBox";

export type Question = { id: string; body: string; details: string | null; topic: string; is_anonymous: boolean; author_id: string | null; author_name: string; area_label: string | null; is_mine: boolean; answer_count: number; created_at: string; author_photo?: string | null; edited_at?: string | null };
export type Answer = { id: string; question_id: string; author_id: string; display_name: string; photo_path: string | null; area_name: string; roots_tag: string | null; body: string; helpful_count: number; i_found_helpful: boolean; is_mine: boolean; created_at: string; edited_at?: string | null };

/** A question with its answers. Name and time only: no location and no roots tag on feed cards. */
export function QuestionCard({ q, answers, photos, tone, act, detail = false }: {
  q: Question; answers: Answer[]; photos: Record<string, string>; tone: string;
  /** No longer used: the feed shows one answer and links to the question page for the rest. */
  expanded?: boolean; onToggle?: () => void; act: QuestionActions;
  /** On the question's own page every answer shows, with no toggle. */
  detail?: boolean;
}) {
  const team = useTeamIds();
  // Feed card (design, Dec 11): who and when, the topic on the right, the question, two lines of details, then
  // ♡ likes · 💬 answers · Share. Answers live on the question page; the 💬 button opens it with the answer box ready.
  const like = useQuestionLike(q.id);
  const n = answers.length;
  // 💬 opens the answers and the answer box right here in the card, like comments (no new screen); again closes.
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(0);
  const mine = answers.find((a) => a.is_mine);
  const sorted = [...answers].sort((x, y) => Number(y.is_mine) - Number(x.is_mine) || y.helpful_count - x.helpful_count);
  const shown = sorted.slice(0, 2 + more);
  const hiddenCount = n - shown.length;
  async function share() {
    const url = `${location.origin}/explore/q/${q.id}`;
    try {
      const nav: Navigator = navigator;
      if (typeof nav.share === "function") await nav.share({ title: q.body, url });
      else { await nav.clipboard.writeText(url); act.toast("Link copied"); }
    } catch { /* closed */ }
  }
  return (
    <article className={`flex flex-col rounded-[22px] border border-line-soft bg-surface ${detail ? "gap-3 p-3.5" : "gap-2 px-3.5 pb-1 pt-3.5"}`}>
      {/* The author's name gets priority width; the topic chip wraps to its own line on narrow
          screens instead of squeezing the name down to "S…" (Dec 21). */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        {q.is_anonymous
          ? <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-line-soft text-slate"><MaskIcon size={16} /></span>
          : <Avatar id={q.author_id ?? q.id} name={q.author_name} url={q.author_photo ? photos[q.author_photo] ?? null : null} size={32} radius={999} />}
        <span className="flex min-w-[9rem] flex-1 flex-col leading-tight">
          {q.is_mine && q.is_anonymous ? <b className="text-[13px]">You (anonymous)</b> : q.author_id && !q.is_anonymous ? (
            <span className="flex min-w-0 items-center"><Link href={q.is_mine ? "/you" : `/p/${q.author_id}`} title={q.author_name} className="min-w-0 truncate text-[13px] font-bold underline-offset-2 hover:underline">{q.is_mine ? "You" : q.author_name}</Link>{team.has(q.author_id) && <TeamBadge />}</span>
          ) : <b className="truncate text-[13px]" title={q.author_name}>{q.author_name}</b>}
          <span className="whitespace-nowrap text-[12px] text-muted">{ago(q.created_at)}{q.edited_at ? " · edited" : ""}</span>
        </span>
        <button aria-label="More options for this question" onClick={() => act.openMenu(q)} className="order-3 -mr-2.5 flex h-11 w-11 flex-none items-center justify-center rounded-xl text-muted sm:order-4"><MoreIcon /></button>
        <span title={q.topic} className={`order-4 ml-[42px] min-w-0 max-w-[calc(100%-42px)] truncate rounded-full px-2.5 py-1 text-[11px] font-bold sm:order-3 sm:ml-0 sm:max-w-[45%] ${tone}`}>{q.topic}</span>
      </div>
      {detail
        ? <h2 className="m-0 text-[18px] font-bold leading-[1.3]">{q.body}</h2>
        : <h2 className="m-0 text-[15px] font-bold leading-[1.35]"><Link href={`/explore/q/${q.id}`} className="underline-offset-2 hover:underline">{q.body}</Link></h2>}
      {/* Feed: two lines of details (the rest is on the question page); question page: all of it. */}
      {q.details && <p className={`m-0 whitespace-pre-wrap leading-normal text-slate ${detail ? "text-sm" : "line-clamp-2 text-[13px]"}`}><LinkText text={q.details} /></p>}
      <div className={`mt-1 flex items-center gap-1 border-t border-line-soft ${detail ? "-mb-2 pt-1" : "pt-0.5"}`}>
        {q.is_mine
          ? <span className="inline-flex min-h-11 items-center gap-1.5 px-1.5 text-[13px] font-semibold text-muted"><HeartIcon />{like.like_count}<span className="sr-only"> likes</span></span>
          : <button aria-pressed={like.i_liked} aria-label={`Like, ${like.like_count}`} onClick={async () => { const err = await like.toggle(); if (err) act.toast(friendly({ message: err })); }}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-1.5 text-[13px] font-semibold ${like.i_liked ? "text-orange-text" : "text-slate"}`}>
              <HeartIcon filled={like.i_liked} />{like.like_count > 0 && like.like_count}
            </button>}
        {detail || (q.is_mine && n === 0)
          ? <span className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[13px] font-semibold text-slate"><ChatIcon size={17} />{n}<span className="sr-only"> answers</span></span>
          : <button aria-expanded={open} aria-controls={`answers-${q.id}`} onClick={() => { setOpen((o) => !o); setMore(0); }}
              aria-label={n ? `${n} ${n === 1 ? "answer" : "answers"}` : "Answer"}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[13px] font-semibold ${open ? "text-green" : "text-slate"}`}><ChatIcon size={17} />{n || "Answer"}</button>}
        <button onClick={share} className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full px-1.5 text-[13px] font-semibold text-slate"><ShareIcon size={17} />Share</button>
      </div>
      {!detail && open && (
        <div id={`answers-${q.id}`} className="flex flex-col gap-2.5 border-t border-line-soft pb-2.5 pt-2.5">
          {shown.map((a) => <AnswerItem key={a.id} a={a} photos={photos} act={act} />)}
          {hiddenCount > 0 && (
            <button onClick={() => setMore((m) => m + 5)} className="-my-2 inline-flex min-h-11 items-center self-start pl-9 text-[13px] font-bold text-slate">
              View {hiddenCount === 1 ? "1 more answer" : `${Math.min(5, hiddenCount)} more of ${hiddenCount}`}
            </button>
          )}
          {q.is_mine
            ? n === 0 && <span className="text-[13px] text-muted">No answers yet. We&apos;ll let you know in Activity.</span>
            : mine
              ? <button onClick={() => act.editAnswer(mine)} className="flex h-11 items-center rounded-full bg-ground px-4 text-left text-[14px] text-muted">Edit your answer…</button>
              : <InlineAnswer q={q} act={act} autoFocus />}
        </div>
      )}
    </article>
  );
}

/** The small answer box, like a comment box: one line that grows, a send arrow, @mentions. Esc, or tapping away
 *  while it's empty, closes it. */
export function InlineAnswer({ q, act, autoFocus = false, onDone }: { q: Question; act: QuestionActions; autoFocus?: boolean; onDone?: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const people = useMentionCandidates(q.id);
  const ready = text.trim().length >= 3 && !busy;
  async function send() {
    if (!ready) return;
    setBusy(true);
    const ok = await act.submitAnswer(q, text, people);
    setBusy(false);
    if (ok) { setText(""); onDone?.(); }
  }
  return (
    <div data-answer-box className="flex flex-col gap-1">
      <div className="flex items-end gap-2">
        <MentionBox id={`answer-${q.id}`} label="Your answer" value={text} onChange={setText} people={people} maxLength={600} rows={1} autoGrow hint={false}
          autoFocus={autoFocus} placeholder="Write an answer…"
          onKeyDown={(e) => { if (e.key === "Escape") onDone?.(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
          onBlur={(e) => { if (!text.trim() && !e.currentTarget.closest("[data-answer-box]")?.contains(e.relatedTarget as Node)) onDone?.(); }}
          className="max-h-[150px] min-h-11 w-full resize-none rounded-[22px] border border-line bg-surface px-4 py-[10px] text-base leading-[1.4] outline-none focus:border-green" />
        <button onClick={send} disabled={!ready} aria-label="Post answer"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-green text-white disabled:bg-line-soft disabled:text-muted"><ArrowIcon size={18} /></button>
      </div>
    </div>
  );
}

/** One answer. Feed: a Facebook-style bubble (photo, then name and text in a grey bubble, then time · Helpful · ⋯).
 *  Question page: a card of its own. */
export function AnswerItem({ a, photos, act, card = false }: { a: Answer; photos: Record<string, string>; act: QuestionActions; card?: boolean }) {
  const team = useTeamIds();
  const [open, setOpen] = useState(false);
  // null = no reply box; otherwise the text it opens with ("@Priya S. " when you reply to someone, like Facebook).
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const replying = replyTo !== null;
  const replyBtn = <button onClick={() => setReplyTo((r) => r === null ? (a.is_mine ? "" : `@${a.display_name} `) : null)} aria-expanded={replying}
    className={card ? "inline-flex min-h-11 items-center px-1 text-[12px] font-semibold text-slate" : "-my-3 inline-flex min-h-11 items-center font-bold text-slate"}>Reply</button>;
  const thread = <ReplyThread answer={a} act={act} replyTo={replyTo} onReply={setReplyTo} onDone={() => setReplyTo(null)} card={card} />;
  const href = a.is_mine ? "/you" : `/p/${a.author_id}`;
  const menu = (
    <button aria-label={a.is_mine ? "More options for your answer" : `More options for ${a.display_name}'s answer`} onClick={() => act.openAnswerMenu(a)}
      className={card ? "-mr-2 flex h-11 w-11 flex-none items-center justify-center rounded-xl text-muted" : "-my-3 flex h-11 min-w-11 items-center justify-center text-muted"}><MoreIcon /></button>
  );
  const helpful = a.is_mine
    ? <span className={card ? "py-2 text-[12px] font-semibold text-muted" : "font-semibold"}>{card ? "Your answer" : "Yours"}{a.helpful_count > 0 ? ` · ${a.helpful_count} found it helpful` : ""}</span>
    : <button aria-pressed={a.i_found_helpful} onClick={() => act.toggleHelpful(a)} aria-label={`Helpful, ${a.helpful_count}`}
        className={card ? `-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[12px] font-semibold ${a.i_found_helpful ? "text-green" : "text-slate"}`
          : `-my-3 inline-flex min-h-11 items-center gap-1 font-bold ${a.i_found_helpful ? "text-green" : "text-slate"}`}>
        {card && <ThumbIcon size={16} />}Helpful{a.helpful_count > 0 ? ` · ${a.helpful_count}` : ""}
      </button>;

  if (!card) {
    const long = a.body.length > 220;
    return (
      <div className="flex items-start gap-2">
        <span aria-hidden="true" className="mt-0.5 flex-none"><Avatar id={a.author_id} name={a.display_name} url={a.photo_path ? photos[a.photo_path] : null} size={28} radius={999} /></span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="self-start rounded-[18px] bg-ground px-3 py-2">
            <Link href={href} className="text-[12px] font-bold underline-offset-2 hover:underline">{a.is_mine ? "You" : a.display_name}</Link>{team.has(a.author_id) && <TeamBadge />}
            <p className={`m-0 whitespace-pre-wrap text-[13px] leading-[1.4] ${long && !open ? "line-clamp-4" : ""}`}><LinkText text={a.body} /></p>
            {long && <button onClick={() => setOpen((o) => !o)} className="-my-2 inline-flex min-h-11 items-center text-[12px] font-bold text-slate">{open ? "See less" : "See more"}</button>}
          </div>
          <span className="flex items-center gap-3 pl-3 text-[12px] text-muted">
            <span>{ago(a.created_at)}{a.edited_at ? " · edited" : ""}</span>
            {helpful}
            {replyBtn}
            {act.reported.includes(a.id) && <span>Reported</span>}
            {menu}
          </span>
          {thread}
        </div>
      </div>
    );
  }
  return (
        <div className="flex flex-col gap-1.5 rounded-[22px] border border-line-soft bg-surface p-3.5">
          <span className="flex items-center gap-2">
            {/* One link per person: the photo and name together, named once for screen readers. */}
            <Link href={href} className="group flex min-w-0 flex-1 items-center gap-2">
              <span aria-hidden="true"><Avatar id={a.author_id} name={a.display_name} url={a.photo_path ? photos[a.photo_path] : null} size={28} radius={999} /></span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="flex min-w-0 items-center"><span title={a.display_name} className="min-w-0 truncate text-[13px] font-bold underline-offset-2 group-hover:underline">{a.is_mine ? "You" : a.display_name}</span>{team.has(a.author_id) && <TeamBadge />}</span>
                <span className="text-[12px] text-muted"><span className="sr-only">, </span>{ago(a.created_at)}{a.edited_at ? " · edited" : ""}</span>
              </span>
            </Link>
            {menu}
          </span>
          <span className="whitespace-pre-wrap text-[14px] leading-[1.45]"><LinkText text={a.body} /></span>
          <span className="flex items-center gap-3">
            {helpful}
            {replyBtn}
            {act.reported.includes(a.id) && <span className="text-xs text-muted">Reported</span>}
          </span>
          {thread}
        </div>
  );
}

/** Replies under an answer (one level, like replies to a comment): small bubbles, "View N more replies",
 *  and a small reply box when you tap Reply. Your own reply can be deleted; anyone else's can be reported. */
function ReplyThread({ answer, act, replyTo, onReply, onDone, card }: { answer: Answer; act: QuestionActions; replyTo: string | null; onReply: (start: string) => void; onDone: () => void; card: boolean }) {
  const team = useTeamIds();
  const { replies, reload } = useReplies(answer.id);
  const [all, setAll] = useState(false);
  const shown = all ? replies : replies.slice(-2);
  async function remove(id: string) {
    const { error } = await getClient().from("answer_replies").delete().eq("id", id);
    if (error) return act.toast(friendly(error));
    reload(); act.toast("Reply deleted");
  }
  if (!replies.length && replyTo === null) return null;
  return (
    <div className={`flex flex-col gap-2 ${card ? "border-t border-line-soft pt-2.5" : "pl-1 pt-1"}`}>
      {replies.length > shown.length && (
        <button onClick={() => setAll(true)} className="-my-2 inline-flex min-h-11 items-center self-start text-[12px] font-bold text-slate">
          View {replies.length - shown.length === 1 ? "1 more reply" : `${replies.length - shown.length} more replies`}
        </button>
      )}
      {shown.map((r) => (
        <div key={r.id} className="flex items-start gap-2">
          <span aria-hidden="true" className="mt-0.5 flex-none"><Avatar id={r.author_id} name={r.display_name} url={null} size={22} radius={999} /></span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="self-start rounded-[16px] bg-ground px-2.5 py-1.5">
              <Link href={r.is_mine ? "/you" : `/p/${r.author_id}`} className="text-[12px] font-bold underline-offset-2 hover:underline">{r.is_mine ? "You" : r.display_name}</Link>{team.has(r.author_id) && <TeamBadge />}
              <p className="m-0 whitespace-pre-wrap text-[13px] leading-[1.4]"><LinkText text={r.body} /></p>
            </div>
            <span className="flex items-center gap-3 pl-2.5 text-[11px] text-muted">
              <span>{ago(r.created_at)}</span>
              {!r.is_mine && <button onClick={() => onReply(`@${r.display_name} `)} className="-my-3 inline-flex min-h-11 items-center font-bold text-slate">Reply<span className="sr-only"> to {r.display_name}</span></button>}
              {r.is_mine
                ? <button onClick={() => remove(r.id)} className="-my-3 inline-flex min-h-11 items-center font-bold text-slate">Delete<span className="sr-only"> your reply</span></button>
                : act.reported.includes(r.id) ? <span>Reported</span>
                : <button onClick={() => act.report({ type: "reply", id: r.id })} className="-my-3 inline-flex min-h-11 items-center font-bold text-slate">Report<span className="sr-only"> {r.display_name}&apos;s reply</span></button>}
            </span>
          </div>
        </div>
      ))}
      {replyTo !== null && <ReplyBox key={replyTo} answer={answer} act={act} start={replyTo} onDone={onDone} onPosted={() => { onDone(); reload(); }} />}
    </div>
  );
}

/** The small reply box. Typing @ lists the people in this question; whoever you pick is told in Activity. */
function ReplyBox({ answer, act, start, onDone, onPosted }: { answer: Answer; act: QuestionActions; start: string; onDone: () => void; onPosted: () => void }) {
  const people = useMentionCandidates(answer.question_id);
  const [text, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const ready = text.trim().length >= 2 && text.trim() !== start.trim() && !busy;
  async function send() {
    if (!ready) return;
    setBusy(true);
    const sb = getClient();
    const body = text.trim();
    const { data: row, error } = await sb.from("answer_replies")
      .insert({ answer_id: answer.id, question_id: answer.question_id, author_id: (await sb.auth.getSession()).data.session!.user.id, body })
      .select("id").single();
    if (!error && row) {
      const tagged = mentionedIds(body, people);
      if (tagged.length) await sb.rpc("add_reply_mentions", { p_reply: row.id, p_ids: tagged });
    }
    setBusy(false);
    if (error) return act.toast(friendly(error, "Couldn't post your reply. Please try again."));
    onPosted(); act.toast("Reply posted");
  }
  return (
    <div data-reply-box className="flex items-end gap-2">
      <MentionBox id={`reply-${answer.id}`} label={`Reply to ${answer.display_name}`} value={text} onChange={setText} people={people}
        maxLength={400} rows={1} autoGrow hint={false} autoFocus placeholder="Write a reply…"
        onKeyDown={(e) => { if (e.key === "Escape") onDone(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
        onBlur={(e) => { if (text.trim() === start.trim() && !e.currentTarget.closest("[data-reply-box]")?.contains(e.relatedTarget as Node)) onDone(); }}
        className="min-h-11 w-full resize-none rounded-[22px] border border-line bg-surface px-3.5 py-[10px] text-base leading-[1.4] outline-none focus:border-green" />
      <button onClick={send} disabled={!ready} aria-label="Post reply"
        className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-green text-white disabled:bg-line-soft disabled:text-muted"><ArrowIcon size={18} /></button>
    </div>
  );
}

export type QuestionActions = {
  openMenu: (q: Question) => void; openAnswerMenu: (a: Answer) => void; answer: (q: Question) => void; editAnswer: (a: Answer) => void; toggleHelpful: (a: Answer) => void;
  submitAnswer: (q: Question, text: string, people: MentionPerson[]) => Promise<boolean>;
  toast: (msg: string) => void;
  report: (t: { type: "question" | "answer" | "reply"; id: string }) => void; reported: string[]; sheets: React.ReactNode;
};

/** Answer, Helpful and the ⋯ menus: Hide / Report for others' content, Edit / Delete for your own. */
export function useQuestionActions({ setAnswers, onHidden, onAnswered, onEdited, toast }: {
  setAnswers: React.Dispatch<React.SetStateAction<Answer[]>>;
  onHidden: (q: Question) => void; onAnswered?: (qid: string) => void; onEdited?: (q: Question) => void; toast: (msg: string) => void;
}): QuestionActions {
  const [menuFor, setMenuFor] = useState<Question | null>(null);
  const [ansMenu, setAnsMenu] = useState<Answer | null>(null);
  const [editing, setEditing] = useState<{ kind: "question"; q: Question } | { kind: "answer"; a: Answer } | null>(null);
  const [editText, setEditText] = useState("");
  const [confirmDel, setConfirmDel] = useState<{ kind: "question"; q: Question } | { kind: "answer"; a: Answer } | null>(null);
  const [answering, setAnswering] = useState<Question | null>(null);
  const [ansText, setAnsText] = useState("");
  const [posting, setPosting] = useState(false);
  const [reporting, setReporting] = useState<{ type: "question" | "answer" | "reply"; id: string } | null>(null);
  const [reported, setReported] = useState<string[]>([]);

  async function me() { return (await getClient().auth.getSession()).data.session!.user.id; }
  // @mentions: the people in the question being answered or edited.
  const ansPeople = useMentionCandidates(answering?.id ?? null);
  const editPeople = useMentionCandidates(editing?.kind === "answer" ? editing.a.question_id : null);

  // Post an answer (the inline box and the sheet both use this); then save its @mentions and refresh.
  async function submitAnswer(q: Question, text: string, people: MentionPerson[]) {
    const sb = getClient();
    const { data: row, error } = await sb.from("answers").insert({ question_id: q.id, author_id: await me(), body: text.trim() }).select("id").single();
    if (error) { toast(friendly(error, "Couldn't post your answer. Please try again.")); return false; }
    const tagged = mentionedIds(text, people);
    if (row && tagged.length) await sb.rpc("add_mentions", { p_answer: row.id, p_ids: tagged });
    toast("Answer posted");
    const { data: fresh } = await sb.rpc("answers_for", { qids: [q.id] });
    setAnswers((prev) => [...prev.filter((x) => x.question_id !== q.id), ...((fresh ?? []) as Answer[])]);
    onAnswered?.(q.id);
    return true;
  }
  async function postAnswer() {
    if (!answering) return;
    setPosting(true);
    const ok = await submitAnswer(answering, ansText, ansPeople);
    setPosting(false);
    if (ok) { setAnswering(null); setAnsText(""); }
  }
  async function sendReport(reason: string) {
    if (!reporting) return;
    const { error } = await getClient().from("reports").insert({ reporter_id: await me(), target_type: reporting.type, target_id: reporting.id, reason });
    const r = reporting;
    setReporting(null);
    if (error) return toast(friendly(error));
    setReported((x) => [...x, r.id]);
    toast("Thanks. Our team will review this.");
  }
  // Only you stop seeing it; nobody is told.
  async function hide(q: Question) {
    setMenuFor(null);
    const { error } = await getClient().from("hidden_questions").insert({ profile_id: await me(), question_id: q.id });
    if (error) return toast(friendly(error));
    onHidden(q);
    toast("Hidden. You won't see this question again.");
  }
  async function toggleHelpful(a: Answer) {
    if (a.is_mine) return;
    const on = !a.i_found_helpful;
    setAnswers((list) => list.map((x) => (x.id === a.id ? { ...x, i_found_helpful: on, helpful_count: x.helpful_count + (on ? 1 : -1) } : x)));
    const sb = getClient();
    const uid = await me();
    const { error } = on
      ? await sb.from("answer_helpful").insert({ answer_id: a.id, profile_id: uid })
      : await sb.from("answer_helpful").delete().eq("answer_id", a.id).eq("profile_id", uid);
    if (error) { setAnswers((list) => list.map((x) => (x.id === a.id ? a : x))); toast(friendly(error)); }
  }

  async function saveEdit() {
    if (!editing) return;
    const body = editText.trim();
    const sb = getClient();
    const { error } = editing.kind === "question"
      ? await sb.rpc("edit_question", { p_id: editing.q.id, p_body: body })
      : await sb.rpc("edit_answer", { p_id: editing.a.id, p_body: body });
    if (error) return toast(friendly(error));
    if (editing.kind === "answer") {
      const tagged = mentionedIds(body, editPeople);
      if (tagged.length) await sb.rpc("add_mentions", { p_answer: editing.a.id, p_ids: tagged });   // new names only; each person is told once
    }
    const now = new Date().toISOString();
    if (editing.kind === "question") onEdited?.({ ...editing.q, body, edited_at: now });
    else { const id = editing.a.id; setAnswers((list) => list.map((x) => (x.id === id ? { ...x, body, edited_at: now } : x))); }
    setEditing(null);
    toast("Saved");
  }
  async function doDelete() {
    if (!confirmDel) return;
    const sb = getClient();
    if (confirmDel.kind === "question") {
      const { error } = await sb.from("questions").delete().eq("id", confirmDel.q.id);
      if (error) return toast(friendly(error));
      onHidden(confirmDel.q);
      toast("Question deleted");
    } else {
      const a = confirmDel.a;
      const { error } = await sb.from("answers").delete().eq("id", a.id);
      if (error) return toast(friendly(error));
      setAnswers((list) => list.filter((x) => x.id !== a.id));
      toast("Answer deleted");
    }
    setConfirmDel(null);
  }

  const sheets = (
    <>
      <Sheet open={!!menuFor} onClose={() => setMenuFor(null)} label="Question options" title={menuFor?.is_mine ? "Your question" : "This question"}>
        {menuFor?.is_mine ? (
          <>
            <MenuItem onClick={() => { if (menuFor) { setEditing({ kind: "question", q: menuFor }); setEditText(menuFor.body); } setMenuFor(null); }}>Edit question</MenuItem>
            <MenuItem warn onClick={() => { if (menuFor) setConfirmDel({ kind: "question", q: menuFor }); setMenuFor(null); }}>Delete question</MenuItem>
          </>
        ) : (
          <>
            <MenuItem onClick={() => menuFor && hide(menuFor)}>Hide this question</MenuItem>
            <MenuItem onClick={() => { if (menuFor) setReporting({ type: "question", id: menuFor.id }); setMenuFor(null); }}>Report question</MenuItem>
          </>
        )}
        <button onClick={() => setMenuFor(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!ansMenu} onClose={() => setAnsMenu(null)} label="Answer options" title={ansMenu?.is_mine ? "Your answer" : `${ansMenu?.display_name ?? ""}'s answer`}>
        {ansMenu?.is_mine ? (
          <>
            <MenuItem onClick={() => { if (ansMenu) { setEditing({ kind: "answer", a: ansMenu }); setEditText(ansMenu.body); } setAnsMenu(null); }}>Edit answer</MenuItem>
            <MenuItem warn onClick={() => { if (ansMenu) setConfirmDel({ kind: "answer", a: ansMenu }); setAnsMenu(null); }}>Delete answer</MenuItem>
          </>
        ) : (
          <MenuItem onClick={() => { if (ansMenu) setReporting({ type: "answer", id: ansMenu.id }); setAnsMenu(null); }}>Report answer</MenuItem>
        )}
        <button onClick={() => setAnsMenu(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!editing} onClose={() => setEditing(null)} label={editing?.kind === "question" ? "Edit question" : "Edit answer"} title={editing?.kind === "question" ? "Edit your question" : "Edit your answer"}>
        <label htmlFor="editText" className="sr-only">Text</label>
        {editing?.kind === "answer"
          ? <MentionBox id="editText" maxLength={600} value={editText} onChange={setEditText} people={editPeople}
              className="min-h-[120px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base leading-normal outline-none focus:border-green" />
          : <textarea id="editText" maxLength={300} value={editText} onChange={(e) => setEditText(e.target.value)}
              className="min-h-[120px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base leading-normal outline-none focus:border-green" />}
        <span className="text-xs text-muted">{editing?.kind === "question" && editText.trim().length < 10 ? "Write at least 10 characters." : "People will see that it was edited."}</span>
        <button onClick={saveEdit} disabled={editText.trim().length < (editing?.kind === "question" ? 10 : 3)} className="h-12 rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">Save</button>
        <button onClick={() => setEditing(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!confirmDel} onClose={() => setConfirmDel(null)} label="Delete" title={confirmDel?.kind === "question" ? "Delete this question?" : "Delete this answer?"}>
        <span className="text-[14px] text-muted">{confirmDel?.kind === "question" ? "Its answers are deleted too. This can't be undone." : "This can't be undone."}</span>
        <button onClick={doDelete} className="h-12 rounded-[18px] bg-warn text-[16px] font-bold text-white">Delete</button>
        <button onClick={() => setConfirmDel(null)} className="h-11 text-sm font-bold text-green">Keep it</button>
      </Sheet>
      <Sheet open={!!answering} onClose={() => setAnswering(null)} label="Your answer" title="Your answer">
        <span className="text-sm text-muted">{answering?.body}</span>
        <label htmlFor="ansText" className="sr-only">Answer</label>
        <MentionBox id="ansText" maxLength={600} value={ansText} onChange={setAnsText} people={ansPeople} placeholder="Share what you know"
          className="min-h-[110px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base leading-normal outline-none focus:border-green" />
        <span className="text-xs text-muted">Answers always show your name, so help stays trusted. Never ask for money or move people to private chats for jobs or visas.</span>
        <button onClick={postAnswer} disabled={posting || ansText.trim().length < 3} className="h-12 rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">Post answer</button>
        {ansText.trim().length < 3 && <span className="-mt-1 text-center text-xs text-muted">Write at least 3 characters to post.</span>}
        <button onClick={() => setAnswering(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!reporting} onClose={() => setReporting(null)} label="Report" title={reporting?.type === "answer" ? "Report this answer" : "Report this question"}>
        <span className="text-[12px] text-muted">The writer won&apos;t know you reported it. Our team reviews every report.</span>
        {REPORT_REASONS.content.map((r) => <MenuItem key={r} onClick={() => sendReport(r)}>{r}</MenuItem>)}
        <button onClick={() => setReporting(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
    </>
  );

  return {
    openMenu: setMenuFor, openAnswerMenu: setAnsMenu, answer: (q) => { setAnswering(q); setAnsText(""); }, submitAnswer, toast,
    editAnswer: (a) => { setEditing({ kind: "answer", a }); setEditText(a.body); }, toggleHelpful,
    report: setReporting, reported, sheets,
  };
}

/** "Nayboro Team" next to a Team member's name on posts (Dec 19). */
function TeamBadge() {
  return <span className="ml-1 inline-flex flex-none items-center rounded-full bg-green-tint px-1.5 py-px align-middle text-[10px] font-bold text-green">Nayboro Team</span>;
}
