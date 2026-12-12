"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BackIcon, useToast, TONE_CLASS } from "@/components/ui";
import { InlineAnswer, QuestionCard, AnswerItem, useQuestionActions, type Question, type Answer } from "../../QuestionCard";

export function QuestionView({ question, answers: first, photos, tone }: { question: Question; answers: Answer[]; photos: Record<string, string>; tone: string }) {
  const router = useRouter();
  const [answers, setAnswers] = useState(first);
  const [q, setQ] = useState(question);
  const [toast, toastNode] = useToast();
  const mine = answers.find((a) => a.is_mine);
  const act = useQuestionActions({ setAnswers, toast, onHidden: () => router.push("/explore"), onEdited: setQ });
  // Opened from a feed card's 💬 button (?answer=1): the answer box is ready to type in.
  useEffect(() => {
    if (new URLSearchParams(location.search).has("answer")) document.getElementById(`answer-${q.id}`)?.focus();
  }, [q.id]);
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-6 pt-4">
        <div className="flex items-center gap-3">
          <button aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/explore"))}
            className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
          <h1 className="m-0 text-[16px] font-bold">Question</h1>
        </div>
        <QuestionCard q={q} answers={answers} photos={photos} tone={TONE_CLASS[tone] ?? TONE_CLASS.grey} expanded detail onToggle={() => {}} act={act} />
        <h2 className="m-0 mt-1 text-xs font-bold tracking-[1px] text-muted">
          {answers.length === 0 ? "NO ANSWERS YET" : `${answers.length} ${answers.length === 1 ? "ANSWER" : "ANSWERS"}`}
        </h2>
        {answers.length === 0 && <p className="m-0 text-[14px] text-muted">{q.is_mine ? "People near you will see your question in the feed." : "Know something about this? Write an answer below."}</p>}
        {answers.map((a) => <AnswerItem key={a.id} a={a} photos={photos} act={act} card />)}
      </div>
      {/* Your own question: say why there's no answer button, and what happens next. */}
      {q.is_mine && (
        <div className="border-t border-line-soft bg-ground px-4 pb-6 pt-3">
          <p className="m-0 rounded-[18px] bg-green-tint px-4 py-3.5 text-[14px] leading-normal">
            <b>You asked this.</b> Neighbors&apos; answers will show here, and we&apos;ll let you know in Activity when someone answers. Use ⋯ to edit or delete it.
          </p>
        </div>
      )}
      {/* The answer box sits at the bottom, like a comment box; once you've answered, it edits your answer. */}
      {!q.is_mine && (
        <div className="border-t border-line-soft bg-ground px-4 pb-5 pt-2.5">
          {mine
            ? <button onClick={() => act.editAnswer(mine)} className="flex h-11 w-full items-center rounded-full bg-surface px-4 text-left text-[14px] text-muted">Edit your answer…</button>
            : <InlineAnswer q={q} act={act} />}
        </div>
      )}
      {act.sheets}
      {toastNode}
    </>
  );
}
