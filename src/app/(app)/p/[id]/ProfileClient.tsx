"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getClient } from "@/lib/supabase/client";
import { REPORT_REASONS, PHONE_VERIFICATION_LIVE, TEAM_LINE } from "@/config/app";
import { LogoMark } from "@/components/Logo";
import { Sheet, MenuItem, friendly, useToast, bothLine, BackIcon, MoreIcon, ShieldIcon, ChatIcon, FlagIcon, BlockIcon, XIcon, Avatar } from "@/components/ui";
import { SayHiSheet, helloStarters } from "@/components/SayHi";

export type Card = {
  is_team?: boolean;
  id: string; display_name: string; first_name: string; photo_path: string | null; intro: string | null;
  area_name: string; shown_root: string | null; metro_name: string | null; joined: string | null;
  phone_verified: boolean; is_new: boolean; roots_match: string | null;
  interests: string[]; shared_interests: string[]; languages: string[]; my_languages: string[];
  shared_event: { title: string; mon: string; day: number } | null;
  hello_state: "none" | "sent" | "received" | "connected"; hello_id: string | null; conversation_id: string | null;
};

const REASONS = REPORT_REASONS.profile;

export function ProfileClient({ card: c, photoUrl, myArea, myRegion, verbs, nav }: { card: Card; photoUrl: string | null; myArea: string; myRegion: string; verbs: Record<string, string>; nav: React.ReactNode }) {
  const router = useRouter();
  const [toast, toastNode] = useToast();
  const [state, setState] = useState(c.hello_state);
  const [conv, setConv] = useState(c.conversation_id);
  const [sheet, setSheet] = useState<null | "hi" | "more" | "report" | "block">(null);
  const [busy, setBusy] = useState(false);

  // "You two have in common" tiles. The count on the People card uses the same rules.
  const tiles: { icon: "pin" | "ball" | "move" | "star"; text: string }[] = [];
  if (c.roots_match?.startsWith("city:")) tiles.push({ icon: "pin", text: `Both from ${c.roots_match.slice(5)}` });
  else if (c.roots_match?.startsWith("region:")) tiles.push({ icon: "pin", text: `Both from ${c.roots_match.slice(7)}` });
  c.shared_interests.slice(0, tiles.length ? 1 : 2).forEach((i) => tiles.push({ icon: verbs[i] === "play" ? "ball" : verbs[i] === "go" || verbs[i] === "do" ? "move" : "star", text: bothLine(i, verbs) }));

  const starters = helloStarters({ first: c.first_name, shared_interests: c.shared_interests, roots_match: c.roots_match, shared_event: c.shared_event }, myArea, myRegion, verbs);
  // Not interested: they leave your suggestions (nobody is told).
  async function notInterested() {
    const me = (await getClient().auth.getSession()).data.session!.user.id;
    await getClient().from("hidden_suggestions").insert({ profile_id: me, hidden_id: c.id });
    setSheet(null);
    try { sessionStorage.setItem("nayboro.flash", `We'll suggest fewer people like ${c.first_name}`); } catch { /* storage blocked */ }
    router.push("/people");
  }
  async function accept() {
    setBusy(true);
    const { data, error } = await getClient().rpc("accept_hello", { h: c.hello_id });
    setBusy(false);
    if (error) return toast("Couldn't accept. Please try again.");
    setConv(data as string); setState("connected"); toast(`You and ${c.first_name} can chat now`);
  }
  async function report(reason: string) {
    const me = (await getClient().auth.getSession()).data.session!.user.id;
    const { error } = await getClient().from("reports").insert({ reporter_id: me, target_type: "profile", target_id: c.id, reason });
    setSheet(null); toast(error ? friendly(error) : "Thanks. Our team will review this.");
  }
  async function block() {
    const me = (await getClient().auth.getSession()).data.session!.user.id;
    await getClient().from("blocks").insert({ blocker_id: me, blocked_id: c.id });
    setSheet(null);
    router.push("/people");
  }

  return (
    <div className="app-frame">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <button aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/people"))} className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-surface"><BackIcon /></button>
        <button aria-label={`More options for ${c.first_name}`} onClick={() => setSheet("more")} className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-surface"><MoreIcon /></button>
      </div>

      <main tabIndex={0} aria-label={`${c.display_name}'s profile`} className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pb-6 pt-1">
        {/* Team members (design, Dec 9): a plain header on the page, the team line, then About. No "Joined" or
            "New here", no in-common tiles or interests: they're here to help, not to be matched. */}
        <section aria-labelledby="name" className={`flex flex-col items-center gap-2.5 text-center ${c.is_team ? "px-2 pb-1 pt-2" : "rounded-3xl border border-line-soft bg-surface px-[18px] py-[22px]"}`}>
          {/* Photo, or initials if there is none or it fails to load. */}
          <span role="img" aria-label={photoUrl ? `${c.first_name}'s photo` : c.display_name}><Avatar id={c.id} name={c.display_name} url={photoUrl} size={104} radius={999} /></span>
          <h1 id="name" className="mt-1 font-display text-[22px] font-extrabold leading-none">{c.display_name}</h1>
          {/* Team members: a small badge and one line, here on the profile only (never on their posts). */}
          {c.is_team && <span className="inline-flex items-center gap-1.5 rounded-full bg-green-tint px-2.5 py-1 text-[12px] font-bold text-green"><LogoMark size={14} label={null} />Nayboro Team</span>}
          <span className="text-[14px] text-slate">{[c.shown_root && `From ${c.shown_root}`, c.metro_name && `Lives near ${c.metro_name}`].filter(Boolean).join(" · ")}</span>
          {c.is_team && <p className="m-0 max-w-[300px] text-[13px] leading-snug text-slate">{TEAM_LINE}</p>}
          {c.joined && !c.is_team && <span className="text-[12px] text-muted">Joined {c.joined}</span>}
          <div className="flex flex-wrap justify-center gap-1.5">
            {/* "Phone verified" stays hidden until phone sign-in exists (docs/SPEC.md). */}
            {PHONE_VERIFICATION_LIVE && c.phone_verified && <span className="inline-flex items-center gap-1 rounded-full bg-green-tint px-2.5 py-[5px] text-xs font-bold text-green"><ShieldIcon size={14} />Phone verified</span>}
            {c.is_new && !c.is_team && <span className="rounded-full bg-ground px-2.5 py-[5px] text-xs font-bold text-muted">New here</span>}
          </div>
        </section>

        {!c.is_team && (tiles.length > 0 || c.shared_event) && (
          <section aria-label="What you have in common" className="flex flex-col gap-2.5 rounded-3xl bg-green-tint p-3.5">
            <span className="text-xs font-bold tracking-[1px] text-green">YOU HAVE IN COMMON</span>
            {tiles.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {tiles.map((t) => (
                  <div key={t.text} className="flex flex-col gap-2 rounded-2xl bg-surface p-3">
                    <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-orange-tint text-orange-icon"><TileIcon kind={t.icon} /></span>
                    <b className="text-sm leading-[1.3]">{t.text}</b>
                  </div>
                ))}
              </div>
            )}
            {c.shared_event && (
              <div className="flex items-center gap-3 rounded-2xl bg-surface p-3">
                <div aria-hidden="true" className="w-[42px] flex-none overflow-hidden rounded-xl border border-line-soft text-center">
                  <div className="bg-orange-logo py-0.5 text-[9px] font-extrabold tracking-[1px]">{c.shared_event.mon}</div>
                  <div className="py-0.5 pb-[3px] font-display text-base font-extrabold">{c.shared_event.day}</div>
                </div>
                <span className="text-sm leading-[1.35]">Both interested in <b>{c.shared_event.title}</b></span>
              </div>
            )}
          </section>
        )}

        {c.intro && (
          <section className="rounded-3xl border border-line-soft bg-surface p-[18px]">
            <span className="text-xs font-bold tracking-[1px] text-muted">ABOUT</span>
            <p className="mt-2 text-[14px] leading-[1.55]">{c.intro}</p>
          </section>
        )}
        {!c.is_team && c.interests.length > 0 && (
          <section className="rounded-3xl border border-line-soft bg-surface p-[18px]">
            <span className="text-xs font-bold tracking-[1px] text-muted">INTO</span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {c.interests.map((i) => {
                const both = c.shared_interests.includes(i);
                return <span key={i} className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold ${both ? "bg-green-tint text-green" : "bg-ground"}`}>{both && <CheckMark />}{i}{both && <span className="sr-only"> (you both like this)</span>}</span>;
              })}
            </div>
            {c.shared_interests.length > 0 && <p className="m-0 mt-2.5 text-[12px] text-muted"><span className="font-semibold text-green">Teal with a tick</span> = you&apos;re into it too.</p>}
          </section>
        )}
        {!c.is_team && c.languages.length > 0 && (
          <section className="rounded-3xl border border-line-soft bg-surface p-[18px]">
            <span className="text-xs font-bold tracking-[1px] text-muted">SPEAKS</span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {c.languages.map((l) => <span key={l} className={`rounded-full px-3.5 py-2 text-sm font-semibold ${c.my_languages.includes(l) ? "bg-green-tint text-green" : "bg-ground"}`}>{l}</span>)}
            </div>
          </section>
        )}
      </main>

      <div className="flex flex-col gap-1.5 border-t border-line-soft bg-surface px-4 pb-3 pt-3">
        {state === "none" && <button onClick={() => setSheet("hi")} className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-green text-[16px] font-bold text-white">{!c.is_team && <ChatIcon />}{c.is_team ? "Say hi" : <>Say hi to {c.first_name}</>}</button>}
        {state === "sent" && <button aria-disabled="true" className="flex h-12 w-full cursor-default items-center justify-center gap-2 rounded-[18px] bg-line-soft text-[16px] font-bold text-muted"><ChatIcon />Hi sent</button>}
        {state === "received" && <button onClick={accept} disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-green text-[16px] font-bold text-white"><ChatIcon />{c.first_name} said hi. Accept</button>}
        {state === "connected" && <Link href={`/chats/${conv}`} className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-green text-[16px] font-bold text-white"><ChatIcon />Open chat</Link>}
        <span className="text-center text-xs text-muted">
          {state === "none" && !c.is_team && `Chat opens only if ${c.first_name} accepts.`}
          {state === "sent" && `We'll let you know when ${c.first_name} replies.`}
          {state === "received" && "Accepting opens a chat for both of you."}
          {state === "connected" && "You're connected."}
        </span>
      </div>
      {nav}

      <SayHiSheet open={sheet === "hi"} onClose={() => setSheet(null)} to={c.id} first={c.first_name} starters={starters} toast={toast}
        onSent={() => { setSheet(null); setState("sent"); }} />

      <Sheet open={sheet === "more"} onClose={() => setSheet(null)} label={c.display_name} title={c.display_name}>
        <MenuItem onClick={notInterested}><XIcon />Not interested</MenuItem>
        <MenuItem warn onClick={() => setSheet("report")}><FlagIcon />Report {c.display_name}</MenuItem>
        <MenuItem warn onClick={() => setSheet("block")}><BlockIcon />Block {c.display_name}</MenuItem>
        <span className="text-[12px] text-muted">{c.first_name} is never told.</span>
        <button onClick={() => setSheet(null)} className="h-11 text-[14px] font-bold text-green">Cancel</button>
      </Sheet>

      <Sheet open={sheet === "report"} onClose={() => setSheet(null)} label={`Report ${c.display_name}`} title={`Report ${c.display_name}`}>
        <span className="text-[12px] text-muted">{c.first_name} won&apos;t know you reported them. In danger? Call 911 first.</span>
        {REASONS.map((r) => <MenuItem key={r} onClick={() => report(r)}>{r}</MenuItem>)}
        <button onClick={() => setSheet(null)} className="h-11 text-[14px] font-bold text-green">Cancel</button>
      </Sheet>

      <Sheet open={sheet === "block"} onClose={() => setSheet(null)} label={`Block ${c.display_name}`} title={`Block ${c.display_name}?`}>
        <span className="text-[14px] leading-normal text-muted">You won&apos;t see each other anywhere on Nayboro, and {c.first_name} can&apos;t message you. They aren&apos;t told.</span>
        <button onClick={block} className="h-12 rounded-[18px] bg-warn text-base font-bold text-white">Block {c.display_name}</button>
        <button onClick={() => setSheet(null)} className="h-11 text-[14px] font-bold text-green">Cancel</button>
      </Sheet>
      {toastNode}
    </div>
  );
}

function TileIcon({ kind }: { kind: "pin" | "ball" | "move" | "star" }) {
  const p = { "aria-hidden": true, width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  if (kind === "pin") return <svg {...p}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
  // "move": an activity you go or do (running, hiking, yoga), not a ball game.
  if (kind === "move") return <svg {...p}><path d="M3 12h4l3-7 4 14 3-7h4" /></svg>;
  if (kind === "ball") return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M5.5 6.5c3 2.5 3 8.5 0 11M18.5 6.5c-3 2.5-3 8.5 0 11" /></svg>;
  return <svg {...p}><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" /></svg>;
}

const CheckMark = () => <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
