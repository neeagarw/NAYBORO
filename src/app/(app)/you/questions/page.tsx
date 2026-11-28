import { Suspense } from "react";
import Link from "next/link";
import { ScreenSkeleton } from "@/components/Skeleton";
import { createClient } from "@/lib/supabase/server";
import { BackLink } from "./BackLink";

export const metadata = { title: "My questions" };

type Mine = { id: string; body: string; topic: string; is_anonymous: boolean; answer_count: number; created_at: string };

// You → My questions. Only you can see this list (anonymous ones included: they're yours).
export default function MyQuestionsPage() {
  return (
    <Suspense fallback={<ScreenSkeleton kind="list" />}>
      <MyQuestions />
    </Suspense>
  );
}

async function MyQuestions() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_questions", { p_limit: 50 });
  const rows = (data ?? []) as Mine[];
  return (
    <div className="app-frame">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-8 pt-4">
        <BackLink />
        <div>
          <h1 className="m-0 font-display text-[26px] font-extrabold">My questions</h1>
          <span className="text-[15px] text-muted">Only you can see this list</span>
        </div>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[20px] border border-line-soft bg-surface px-5 py-8 text-center">
            <span className="text-[15px] text-muted">You haven&apos;t asked anything yet.</span>
            <Link href="/explore/ask" className="flex min-h-11 items-center rounded-[14px] bg-green px-5 font-bold text-white">Ask a question</Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface [&>*+*]:border-t [&>*+*]:border-line-soft">
            {rows.map((q) => (
              <Link key={q.id} href={`/explore/q/${q.id}`} className="flex flex-col gap-1 px-4 py-3.5">
                <span className="text-[16px] font-bold leading-snug">{q.body}</span>
                <span className="text-[13px] text-muted">
                  {q.topic} · {q.answer_count} {Number(q.answer_count) === 1 ? "answer" : "answers"}{q.is_anonymous ? " · Asked anonymously" : ""}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
