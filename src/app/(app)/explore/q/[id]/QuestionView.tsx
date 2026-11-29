"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BackIcon, useToast, TONE_CLASS } from "@/components/ui";
import { QuestionCard, useQuestionActions, type Question, type Answer } from "../../QuestionCard";

export function QuestionView({ question, answers: first, photos, tone }: { question: Question; answers: Answer[]; photos: Record<string, string>; tone: string }) {
  const router = useRouter();
  const [answers, setAnswers] = useState(first);
  const [q, setQ] = useState(question);
  const [toast, toastNode] = useToast();
  const act = useQuestionActions({ setAnswers, toast, onHidden: () => router.push("/explore"), onEdited: setQ });
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-8 pt-4">
        <button aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/explore"))}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
        <h1 className="sr-only">Question</h1>
        <QuestionCard q={q} answers={answers} photos={photos} tone={TONE_CLASS[tone] ?? TONE_CLASS.grey} expanded detail onToggle={() => {}} act={act} />
      </div>
      {act.sheets}
      {toastNode}
    </>
  );
}
