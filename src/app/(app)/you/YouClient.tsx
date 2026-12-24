"use client";

import Link from "next/link";
import { Avatar, ChevronIcon, CalendarIcon } from "@/components/ui";

const Row = ({ href, icon, label, sub, value, warn }: { href: string; icon: React.ReactNode; label: string; sub?: string; value?: number; warn?: boolean }) => (
  <Link href={href} className={`flex h-[56px] items-center gap-3 px-4 ${warn ? "text-warn" : ""}`}>
    <span className={`flex w-[22px] flex-none justify-center ${warn ? "text-warn" : "text-green"}`}>{icon}</span>
    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate whitespace-nowrap text-[16px]">{label}</span>{sub && <span className="truncate whitespace-nowrap text-[12px] text-muted">{sub}</span>}</span>
    {value !== undefined && <span className="flex-none text-[14px] font-semibold text-muted">{value}</span>}
    {!warn && <span className="text-muted"><ChevronIcon /></span>}
  </Link>
);
const box = "overflow-hidden rounded-[20px] border border-line-soft bg-surface [&>*+*]:border-t [&>*+*]:border-line-soft";
const I = (d: string) => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

export function YouClient({ userId, name, line, interests, photo, hasPhoto, hasIntro, questions, events, admin }: {
  userId: string; name: string; line: string; interests: string[]; photo: string | null;
  hasPhoto: boolean; hasIntro: boolean; questions: number; events: number; admin: boolean;
}) {
  // Name, hometown, area and interests come from sign-up; a photo and a line about you finish it.
  const pct = 60 + (hasPhoto ? 25 : 0) + (hasIntro ? 15 : 0);
  const next = !hasPhoto ? "Add a photo. People with a clear face photo get more replies."
    : !hasIntro ? "Add a line about yourself so people know what to say hi about." : null;
  return (
    <div className="flex flex-col gap-4 px-4 pb-8 pt-2">
      <section aria-label="Your profile" className="flex flex-col gap-2 rounded-[22px] border border-line-soft bg-surface p-4 shadow-[0_4px_16px_rgba(7,91,97,0.08)]">
        <span className="flex items-center justify-between">
          <Avatar id={userId} name={name} url={photo} size={64} radius={999} />
          <Link href="/you/edit" className="flex h-11 flex-none items-center rounded-full bg-green px-5 text-[14px] font-bold text-white">Edit</Link>
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className="text-[19px]">{name}</b>
          {line && <span className="text-[13px] text-muted">{line}</span>}
          {interests.length > 0 && <span className="text-[12px] text-muted">{interests.slice(0, 4).join(" · ")}</span>}
        </span>
      </section>

      {next && (
        <section aria-label="Profile completeness" className="flex flex-col gap-2.5 rounded-[20px] bg-green-tint p-3.5">
          <div className="flex items-center justify-between">
            <b className="text-[14px]">Profile {pct}% complete</b>
            <Link href="/you/edit" className="flex min-h-11 items-center text-[14px] font-bold text-green">Finish</Link>
          </div>
          <div role="progressbar" aria-label="Profile complete" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-full bg-green" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[13px] text-slate">{next}</span>
        </section>
      )}

      <div className={box}>
        <Row href="/you/questions" icon={I("M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z")} label="My questions" sub="Only you can see this list" value={questions} />
        <Row href="/explore?tab=events&chip=Interested" icon={<CalendarIcon size={20} />} label="Events I'm interested in" value={events} />
      </div>

      <div className={box}>
        <Row href="/you/settings" icon={I("M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15.1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.2V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z")} label="Settings and privacy" />
        <Row href="/help" icon={I("M4 5h16v11H9l-5 4z")} label="Help and feedback" />
        {admin && <Row href="/admin" icon={I("M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z")} label="Admin" />}
      </div>

      <form action="/auth/signout" method="post" className={box}>
        <button className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left text-[16px] text-warn">
          {I("M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11")}Log out
        </button>
      </form>
    </div>
  );
}
