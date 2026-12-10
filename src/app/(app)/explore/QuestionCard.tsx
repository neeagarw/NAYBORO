"use client";

import Link from "next/link";
import { LinkText } from "@/components/LinkText";
import { useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { Avatar, Sheet, MenuItem, ago, friendly, MaskIcon, MoreIcon, ThumbIcon, ChatIcon } from "@/components/ui";
import { REPORT_REASONS } from "@/config/app";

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
  // Feed: one short answer preview per question, so a busy question never buries the next one (feedback, Dec 10).
  // "See all N answers" opens the question page, where every answer shows in full.
  // Your own answer is the preview when you have one, so you see it right after posting.
  const shown = detail ? answers : [answers.find((a) => a.is_mine) ?? answers[0]].filter(Boolean);
  return (
    <article className={`flex flex-col rounded-[22px] border border-line-soft bg-surface ${detail ? "gap-3 p-4" : "gap-2.5 p-3.5"}`}>
      <div className="flex items-center gap-2.5">
        {q.is_anonymous
          ? <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-line-soft text-slate"><MaskIcon size={16} /></span>
          : <Avatar id={q.author_id ?? q.id} name={q.author_name} url={q.author_photo ? photos[q.author_photo] ?? null : null} size={32} radius={999} />}
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          {q.is_mine && q.is_anonymous ? <b className="text-[14px]">You (anonymous)</b> : q.author_id && !q.is_anonymous ? (
            <Link href={q.is_mine ? "/you" : `/p/${q.author_id}`} className="text-[14px] font-bold underline-offset-2 hover:underline">{q.is_mine ? "You" : q.author_name}</Link>
          ) : <b className="text-[14px]">{q.author_name}</b>}
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">{ago(q.created_at)}{q.edited_at ? " · edited" : ""}
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>{q.topic}</span>
          </span>
        </span>
        <button aria-label="More options for this question" onClick={() => act.openMenu(q)} className="-mr-2.5 flex h-11 w-11 flex-none items-center justify-center rounded-xl text-muted"><MoreIcon /></button>
      </div>
      {detail
        ? <h2 className="m-0 text-[20px] font-bold leading-[1.3]">{q.body}</h2>
        : <h2 className="m-0 text-[16px] font-bold leading-[1.35]"><Link href={`/explore/q/${q.id}`} className="underline-offset-2 hover:underline">{q.body}</Link></h2>}
      {/* Feed: two lines of details (the rest is on the question page); question page: all of it. */}
      {q.details && <p className={`-mt-1 whitespace-pre-wrap leading-normal text-slate ${detail ? "text-sm" : "line-clamp-2 text-[13px]"}`}><LinkText text={q.details} /></p>}
      {!detail && shown.map((a) => <AnswerItem key={a.id} a={a} photos={photos} act={act} />)}
      {!detail && <div className="flex items-center justify-between gap-2.5">
        {answers.length === 0 ? <span className="text-[13px] text-muted">No answers yet</span>
          : answers.length === 1 || detail ? <span className="text-[13px] text-muted">{detail && answers.length > 1 ? `${answers.length} answers` : ""}</span>
          : <Link href={`/explore/q/${q.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-green"><ChatIcon size={16} />See all {answers.length} answers</Link>}
        {!q.is_mine && (() => {
          // One answer per person: once you've answered, the button edits your answer.
          const mine = answers.find((a) => a.is_mine);
          return <button onClick={() => (mine ? act.editAnswer(mine) : act.answer(q))} className="inline-flex h-11 flex-none items-center rounded-[14px] border-2 border-green bg-surface px-[18px] text-sm font-bold text-green">{mine ? "Edit your answer" : "Answer"}</button>;
        })()}
      </div>}
    </article>
  );
}

/** One answer: in the feed a tinted block inside the question card; on the question page a card of its own. */
export function AnswerItem({ a, photos, act, card = false }: { a: Answer; photos: Record<string, string>; act: QuestionActions; card?: boolean }) {
  return (
        <div className={`flex flex-col ${card ? "gap-1.5 rounded-[22px] border border-line-soft bg-surface p-4" : "gap-1 rounded-2xl bg-ground px-3 py-2.5"}`}>
          <span className="flex items-center gap-2">
            {/* One link per person: the photo and name together, named once for screen readers. */}
            <Link href={a.is_mine ? "/you" : `/p/${a.author_id}`} className="group flex min-w-0 flex-1 items-center gap-2">
              <span aria-hidden="true"><Avatar id={a.author_id} name={a.display_name} url={a.photo_path ? photos[a.photo_path] : null} size={card ? 28 : 24} radius={999} /></span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className={`font-bold underline-offset-2 group-hover:underline ${card ? "text-[14px]" : "text-[13px]"}`}>{a.is_mine ? "You" : a.display_name}</span>
                <span className="text-[12px] text-muted"><span className="sr-only">, </span>{ago(a.created_at)}{a.edited_at ? " · edited" : ""}</span>
              </span>
            </Link>
            <button aria-label={a.is_mine ? "More options for your answer" : `More options for ${a.display_name}'s answer`} onClick={() => act.openAnswerMenu(a)}
              className="-mr-2 flex h-11 w-11 flex-none items-center justify-center rounded-xl text-muted"><MoreIcon /></button>
          </span>
          <span className={`whitespace-pre-wrap leading-[1.45] ${card ? "text-[15px]" : "line-clamp-3 text-[14px]"}`}><LinkText text={a.body} /></span>
          <span className="flex items-center gap-3">
            {a.is_mine ? (
              <span className="py-2 text-[13px] font-semibold text-muted">Your answer{a.helpful_count > 0 ? ` · ${a.helpful_count} found it helpful` : ""}</span>
            ) : (
              <button aria-pressed={a.i_found_helpful} onClick={() => act.toggleHelpful(a)} aria-label={`Helpful, ${a.helpful_count}`}
                className={`-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[13px] font-semibold ${a.i_found_helpful ? "text-green" : "text-slate"}`}>
                <ThumbIcon size={16} />Helpful · {a.helpful_count}
              </button>
            )}
            {act.reported.includes(a.id) && <span className="text-xs text-muted">Reported</span>}
          </span>
        </div>
  );
}

export type QuestionActions = {
  openMenu: (q: Question) => void; openAnswerMenu: (a: Answer) => void; answer: (q: Question) => void; editAnswer: (a: Answer) => void; toggleHelpful: (a: Answer) => void;
  report: (t: { type: "question" | "answer"; id: string }) => void; reported: string[]; sheets: React.ReactNode;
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
  const [reporting, setReporting] = useState<{ type: "question" | "answer"; id: string } | null>(null);
  const [reported, setReported] = useState<string[]>([]);

  async function me() { return (await getClient().auth.getSession()).data.session!.user.id; }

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

  async function saveEdit() {
    if (!editing) return;
    const body = editText.trim();
    const sb = getClient();
    const { error } = editing.kind === "question"
      ? await sb.rpc("edit_question", { p_id: editing.q.id, p_body: body })
      : await sb.rpc("edit_answer", { p_id: editing.a.id, p_body: body });
    if (error) return toast(friendly(error));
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
        <textarea id="editText" maxLength={editing?.kind === "question" ? 300 : 600} value={editText} onChange={(e) => setEditText(e.target.value)}
          className="min-h-[120px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base leading-normal outline-none focus:border-green" />
        <span className="text-xs text-muted">{editing?.kind === "question" && editText.trim().length < 10 ? "Write at least 10 characters." : "People will see that it was edited."}</span>
        <button onClick={saveEdit} disabled={editText.trim().length < (editing?.kind === "question" ? 10 : 3)} className="h-14 rounded-[18px] bg-green text-[17px] font-bold text-white disabled:bg-line disabled:text-muted">Save</button>
        <button onClick={() => setEditing(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!confirmDel} onClose={() => setConfirmDel(null)} label="Delete" title={confirmDel?.kind === "question" ? "Delete this question?" : "Delete this answer?"}>
        <span className="text-[15px] text-muted">{confirmDel?.kind === "question" ? "Its answers are deleted too. This can't be undone." : "This can't be undone."}</span>
        <button onClick={doDelete} className="h-14 rounded-[18px] bg-warn text-[17px] font-bold text-white">Delete</button>
        <button onClick={() => setConfirmDel(null)} className="h-11 text-sm font-bold text-green">Keep it</button>
      </Sheet>
      <Sheet open={!!answering} onClose={() => setAnswering(null)} label="Your answer" title="Your answer">
        <span className="text-sm text-muted">{answering?.body}</span>
        <label htmlFor="ansText" className="sr-only">Answer</label>
        <textarea id="ansText" maxLength={600} value={ansText} onChange={(e) => setAnsText(e.target.value)} placeholder="Share what you know" className="min-h-[110px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base leading-normal outline-none focus:border-green" />
        <span className="text-xs text-muted">Answers always show your name, so help stays trusted. Never ask for money or move people to private chats for jobs or visas.</span>
        <button onClick={postAnswer} disabled={posting || ansText.trim().length < 3} className="h-14 rounded-[18px] bg-green text-[17px] font-bold text-white disabled:bg-line disabled:text-muted">Post answer</button>
        {ansText.trim().length < 3 && <span className="-mt-1 text-center text-xs text-muted">Write at least 3 characters to post.</span>}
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
    openMenu: setMenuFor, openAnswerMenu: setAnsMenu, answer: (q) => { setAnswering(q); setAnsText(""); },
    editAnswer: (a) => { setEditing({ kind: "answer", a }); setEditText(a.body); }, toggleHelpful,
    report: setReporting, reported, sheets,
  };
}
