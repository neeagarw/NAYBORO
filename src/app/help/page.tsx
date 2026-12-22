import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HelpClient } from "./HelpClient";
import { TOPICS } from "./topics";
import { FAQ_ITEMS } from "@/components/Faq";
import { PublicFooter } from "@/components/PublicFooter";
import { APP } from "@/config/app";
import { getUser } from "@/lib/supabase/user";

export const metadata: Metadata = {
  title: "Help",
  description: `Help and answers for ${APP.name}: who it's for, which DFW suburbs are forming, safety, and how to reach us.`,
};

// Help is public (P0-6): the static shell is the public FAQ; signed-in members get the
// full Help screen (with the message form) streamed in behind it.
export default function HelpPage({ searchParams }: PageProps<"/help">) {
  return (
    <Suspense fallback={<PublicHelp />}>
      <HelpDynamic searchParams={searchParams} />
    </Suspense>
  );
}

async function HelpDynamic({ searchParams }: { searchParams: PageProps<"/help">["searchParams"] }) {
  const user = await getUser();
  if (!user) return <PublicHelp />;
  const { topic } = await searchParams;
  const t = typeof topic === "string" && TOPICS.some(([k]) => k === topic) ? topic : "account";
  return <HelpClient userId={user.id} email={user.email ?? ""} initialTopic={t} />;
}

function PublicHelp() {
  return (
    <div className="min-h-dvh bg-mist text-ink">
      <div className="mx-auto max-w-3xl px-5 py-8">
        <Link href="/" className="inline-flex min-h-12 items-center text-[14px] font-bold text-teal">← Back to {APP.name}</Link>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Help</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-muted">
          Answers to the questions people ask most. Still stuck? Email{" "}
          <a href={`mailto:${APP.contactEmail}`} className="font-semibold text-teal underline underline-offset-2">{APP.contactEmail}</a>{" "}
          and a real person will reply.
        </p>
        <main className="mt-8 flex flex-col gap-3">
          {FAQ_ITEMS.map(([q, a]) => (
            <div key={q} className="rounded-[24px] border border-teal-line bg-white p-5">
              <h2 className="m-0 text-[17px] font-bold">{q}</h2>
              <p className="m-0 mt-1.5 text-[15px] leading-relaxed text-muted">{a}</p>
            </div>
          ))}
        </main>
        <div className="mt-8 rounded-[24px] border border-teal-line bg-white p-5">
          <h2 className="m-0 text-[17px] font-bold">New to Dallas-Fort Worth?</h2>
          <p className="m-0 mt-1.5 text-[15px] leading-relaxed text-muted">
            Read our free guide, <Link href="/dfwguide" className="font-bold text-teal underline underline-offset-2">New in DFW: Your First 30 Days</Link> — where to live, schools, groceries, Sunday classes and a 30-day checklist.
          </p>
        </div>
        <p className="mt-8 text-[15px] text-muted">
          Already a member? <Link href="/login?next=%2Fhelp" className="inline-flex min-h-12 items-center font-bold text-teal underline underline-offset-2">Log in to message us</Link>
        </p>
        <PublicFooter />
      </div>
    </div>
  );
}
