"use client";

import { useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { Sheet, friendly } from "@/components/ui";
import { UI } from "@/config/app";

/** Two suggested notes from what you share (an interest, your hometown, an event), else a friendly default. */
export function helloStarters(p: { first: string; shared_interests: string[]; roots_match: string | null; shared_event?: { title: string } | null },
  myArea: string, myRegion: string, verbs: Record<string, string>): string[] {
  const i = p.shared_interests[0];
  const out = [
    p.roots_match && `Hi! I'm also from ${p.roots_match.startsWith("city:") ? p.roots_match.slice(5) : myRegion}. How long have you been around ${myArea}?`,
    i && (verbs[i] !== "into" ? `Saw you're into ${i.toLowerCase()} too. Up for a game sometime?` : `Fellow ${i.toLowerCase()} fan here! Want to meet up?`),
    p.shared_event && `Are you going to the ${p.shared_event.title}?`,
  ].filter(Boolean) as string[];
  if (out.length < 2) out.push(`Hi ${p.first}! I'm around ${myArea} too. Coffee sometime?`);
  return out.slice(0, 2);
}

/** "Say hi to Kavya": pick a suggested note or write your own (optional, 200 characters), then Send hi. */
export function SayHiSheet({ open, onClose, to, first, starters, onSent, toast }: {
  open: boolean; onClose: () => void; to: string; first: string; starters: string[];
  onSent: () => void; toast: (m: string) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const { error } = await getClient().rpc("say_hi", { p_to: to, p_message: text.trim() });
    setBusy(false);
    if (error) return toast(friendly(error, "Couldn't send. Please try again."));
    setText("");
    onSent();
    toast(`Hi sent. ${first} will see it in Chats.`);
  }
  return (
    <Sheet open={open} onClose={onClose} label={`Say hi to ${first}`} title={`Say hi to ${first}`}>
      <span className="text-[13px] text-muted">A chat opens if {first} accepts. Add a note if you like.</span>
      <div className="flex flex-col gap-2">
        {starters.map((s) => (
          <button key={s} aria-pressed={text === s} onClick={() => setText(text === s ? "" : s)}
            className={`min-h-12 rounded-[14px] border-2 px-3.5 py-2.5 text-left text-[14px] ${text === s ? "border-green bg-green-tint" : "border-line-soft bg-ground"}`}>{s}</button>
        ))}
      </div>
      <label htmlFor="hiText" className="text-[13px] font-bold">Your note <span className="font-normal text-muted">(optional)</span></label>
      <textarea id="hiText" maxLength={UI.helloMax} aria-describedby="hiCount" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a short hello"
        className="-mt-1 min-h-[84px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base outline-none focus:border-green" />
      <span id="hiCount" aria-live="polite" className={`-mt-1 self-end text-xs ${text.length >= UI.helloMax ? "font-bold text-warn" : "text-muted"}`}>{text.length}/{UI.helloMax}</span>
      <button onClick={send} disabled={busy} className="h-12 rounded-[18px] bg-green text-base font-bold text-white disabled:bg-line disabled:text-muted">Send hi</button>
      <button onClick={onClose} className="h-11 text-[14px] font-bold text-green">Cancel</button>
    </Sheet>
  );
}
