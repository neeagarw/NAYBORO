"use client";

import Link from "next/link";
import { useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { Avatar, Sheet, MenuItem, ago, friendly, MaskIcon, MoreIcon, ThumbIcon, ChatIcon } from "@/components/ui";
import { REPORT_REASONS } from "@/config/app";

export type Question = { id: string; body: string; details: string | null; topic: string; is_anonymous: boolean; author_id: string | null; author_name: string; area_label: string | null; is_mine: boolean; answer_count: number; created_at: string };
export type Answer = { id: string; question_id: string; author_id: string; display_name: string; photo_path: string | null; area_name: string; roots_tag: string | null; body: string; helpful_count: number; i_found_helpful: boolean; is_mine: boolean };

/** A question with its answers. Name and time only: no location and no roots tag on feed cards. */
export function QuestionCard({ q, answers, photos, tone, expanded, onToggle, act }: {
  q: Question; answers: Answer[]; photos: Record<string, string>; tone: string;
  expanded: boolean; onToggle: () => void; act: QuestionActions;
}) {
  const shown = expanded ? answers : answers.slice(0, 1);
  return (
    <article className="flex flex-col gap-3 rounded-[22px] border border-line-soft bg-surface p-4">
      <div className="flex items-center gap-2.5">
        {q.is_anonymous
          ? <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-line-soft text-slate"><MaskIcon size={18} /></span>
          : <Avatar id={q.author_id ?? q.id} name={q.author_name} url={null} size={36} radius={999} />}
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          {q.is_mine && q.is_anonymous ? <b className="text-[15px]">You (anonymous)</b> : q.author_id && !q.is_anonymous ? (
            <Link href={q.is_mine ? "/you" : `/p/${q.author_id}`} className="text-[15px] font-bold underline-offset-2 hover:underline">{q.is_mine ? "You" : q.author_name}</Link>
          ) : <b className="text-[15px]">{q.author_name}</b>}
          <span className="text-[13px] text-muted">{ago(q.created_at)}</span>
        </span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{q.topic}</span>
        {!q.is_mine && (
          <button aria-label="More options for this question" onClick={() => act.openMenu(q)} className="-mr-2 flex h-11 w-9 flex-none items-center justify-center rounded-xl text-muted"><MoreIcon /></button>
        )}
      </div>
      <h2 className="m-0 text-[18px] font-bold leading-[1.35]">{q.body}</h2>
      {q.details && <p className="-mt-1 text-sm leading-normal text-slate">{q.details}</p>}
      {shown.map((a) => (
        <div key={a.id} className="flex flex-col gap-1.5 rounded-2xl bg-ground p-3">
          <span className="flex items-center gap-2">
            <Link href={a.is_mine ? "/you" : `/p/${a.author_id}`} tabIndex={-1} aria-hidden="true"><Avatar id={a.author_id} name={a.display_name} url={a.photo_path ? photos[a.photo_path] : null} size={28} radius={999} /></Link>
            <Link href={a.is_mine ? "/you" : `/p/${a.author_id}`} className="text-[14px] font-bold underline-offset-2 hover:underline">{a.is_mine ? "You" : a.display_name}</Link>
          </span>
          <span className="whitespace-pre-wrap text-[15px] leading-[1.45]">{a.body}</span>
          <span className="flex items-center gap-3">
            <button aria-pressed={a.i_found_helpful} disabled={a.is_mine} onClick={() => act.toggleHelpful(a)} aria-label={`Helpful, ${a.helpful_count}`}
              className={`-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[13px] font-semibold ${a.i_found_helpful ? "text-green" : "text-muted"}`}>
              <ThumbIcon size={16} />Helpful · {a.helpful_count}
            </button>
            {!a.is_mine && (act.reported.includes(a.id)
              ? <span className="text-xs text-muted">Reported</span>
              : <button onClick={() => act.report({ type: "answer", id: a.id })} className="ml-auto min-h-11 text-xs font-semibold text-muted underline">Report</button>)}
          </span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2.5">
        {answers.length === 0 ? <span className="text-[13px] text-muted">No answers yet</span>
          : answers.length === 1 ? <span />
          : <button onClick={onToggle} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-green"><ChatIcon size={16} />{expanded ? "Show less" : `See all ${answers.length} answers`}</button>}
        {!q.is_mine && <button onClick={() => act.answer(q)} className="inline-flex h-11 flex-none items-center rounded-[14px] border-2 border-green bg-surface px-[18px] text-sm font-bold text-green">Answer</button>}
      </div>
    </article>
  );
}

export type QuestionActions = {
  openMenu: (q: Question) => void; answer: (q: Question) => void; toggleHelpful: (a: Answer) => void;
  report: (t: { type: "question" | "answer"; id: string }) => void; reported: string[]; sheets: React.ReactNode;
};

/** Answer, Helpful, ⋯ (Hide this question / Report question) and Report, with their sheets. */
export function useQuestionActions({ setAnswers, onHidden, onAnswered, toast }: {
  setAnswers: React.Dispatch<React.SetStateAction<Answer[]>>;
  onHidden: (q: Question) => void; onAnswered?: (qid: string) => void; toast: (msg: string) => void;
}): QuestionActions {
  const [menuFor, setMenuFor] = useState<Question | null>(null);
  const [answering, setAnswering] = useState<Question | null>(null);
  const [ansText, setAnsText] = useState("");
  const [posting, setPosting] = useState(false);
  const [reporting, setReporting] = useState<{ type: "question" | "answer"; id: string } | null>(null);
  const [reported, setReported] = useState<string[]>([]);

  async function me() { return (await getClient().auth.getUser()).data.user!.id; }

  async function postAnswer() {
    if (!answering) return;
    setPosting(true);
    const sb = getClient();
    const { error } = await sb.from("answers").insert({ question_id: answering.id, author_id: await me(), body: ansText.trim() });
    setPosting(false);
    if (error) return toast(friendly(error, "Couldn't post your answer. Please try again."));
    const qid = answering.id;
    setAnswering(null); setAnsText("");
    toast("Answer posted");
    const { data: fresh } = await sb.rpc("answers_for", { qids: [qid] });
    setAnswers((prev) => [...prev.filter((x) => x.question_id !== qid), ...((fresh ?? []) as Answer[])]);
    onAnswered?.(qid);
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

  const sheets = (
    <>
      <Sheet open={!!menuFor} onClose={() => setMenuFor(null)} label="Question options" title="This question">
        <MenuItem onClick={() => menuFor && hide(menuFor)}>Hide this question</MenuItem>
        <MenuItem onClick={() => { if (menuFor) setReporting({ type: "question", id: menuFor.id }); setMenuFor(null); }}>Report question</MenuItem>
        <button onClick={() => setMenuFor(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!answering} onClose={() => setAnswering(null)} label="Your answer" title="Your answer">
        <span className="text-sm text-muted">{answering?.body}</span>
        <label htmlFor="ansText" className="sr-only">Answer</label>
        <textarea id="ansText" maxLength={600} value={ansText} onChange={(e) => setAnsText(e.target.value)} placeholder="Share what you know" className="min-h-[110px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base leading-normal outline-none focus:border-green" />
        <span className="text-xs text-muted">Answers always show your name, so help stays trusted. Never ask for money or move people to private chats for jobs or visas.</span>
        <button onClick={postAnswer} disabled={posting || ansText.trim().length < 3} className="h-14 rounded-[18px] bg-green text-[17px] font-bold text-white disabled:bg-line disabled:text-muted">Post answer</button>
        <button onClick={() => setAnswering(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!reporting} onClose={() => setReporting(null)} label="Report" title={reporting?.type === "answer" ? "Report this answer" : "Report this question"}>
        <span className="text-[13px] text-muted">The writer won&apos;t know you reported it. Our team reviews every report.</span>
        {REPORT_REASONS.content.map((r) => <MenuItem key={r} onClick={() => sendReport(r)}>{r}</MenuItem>)}
        <button onClick={() => setReporting(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
    </>
  );

  return {
    openMenu: setMenuFor, answer: (q) => { setAnswering(q); setAnsText(""); }, toggleHelpful,
    report: setReporting, reported, sheets,
  };
}
