import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ScreenSkeleton } from "@/components/Skeleton";
import { createClient } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { getAppConfig } from "@/lib/config";
import { shellData } from "@/components/AppShell";
import { BottomNav, DesktopLayout } from "@/components/BottomNav";
import type { Question, Answer } from "../../QuestionCard";
import { QuestionView } from "./QuestionView";

export const metadata = { title: "Question" };

// One question with all its answers (opened from Search and Activity). question_detail applies the feed's rules.
export default function QuestionPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ScreenSkeleton kind="feed" />}>
      <One params={params} />
    </Suspense>
  );
}

async function One({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [cfg, shell, { data: q }, { data: ans }] = await Promise.all([
    getAppConfig(), shellData(),
    supabase.rpc("question_detail", { p_id: id }).maybeSingle(),
    supabase.rpc("answers_for", { qids: [id] }),
  ]);
  if (!q) notFound();
  const answers = (ans ?? []) as Answer[];
  const photos = await signPhotos([...answers.map((a) => a.photo_path), (q as Question).author_photo]);
  const question = q as Question;
  const tone = cfg.topics.find((t) => t.name === question.topic)?.tone ?? "grey";
  return (
    <DesktopLayout tab="explore" badge={shell.badge} me={shell.me}>
      <div className="app-frame">
        <QuestionView question={question} answers={answers} photos={photos} tone={tone} />
        <BottomNav tab="explore" badge={shell.badge} me={shell.me} />
      </div>
    </DesktopLayout>
  );
}
