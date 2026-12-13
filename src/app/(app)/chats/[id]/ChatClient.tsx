"use client";

import Link from "next/link";
import { LinkText } from "@/components/LinkText";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getClient } from "@/lib/supabase/client";
import { Avatar, Sheet, MenuItem, friendly, useToast, BackIcon, MoreIcon, ShieldIcon, ArrowIcon } from "@/components/ui";
import { SafetyTips } from "@/components/SafetyTips";
import { REPORT_REASONS, UI, CHAT_STARTERS } from "@/config/app";

export type Header = { other_id: string; display_name: string; first_name: string; photo_path: string | null; subtitle: string; context: string; muted: boolean };
export type Msg = { id: string; sender_id: string; body: string; created_at: string; edited_at?: string | null };

// Always shown oldest to newest, ties broken by id, whatever order rows arrive in (load, realtime, send).
const byTime = (a: Msg, b: Msg) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

const REASONS = REPORT_REASONS.chat;

function dayLabel(iso: string) {
  const d = new Date(iso), now = new Date();
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
}
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });


export function ChatClient({ conv, me, header: h, photoUrl, initial }: { conv: string; me: string; header: Header; photoUrl: string | null; initial: Msg[] }) {
  const router = useRouter();
  const [toast, toastNode] = useToast();
  const [msgs, setMsgs] = useState<Msg[]>(() => [...initial].sort(byTime));
  const [msgMenu, setMsgMenu] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [editText, setEditText] = useState("");
  const [confirmDel, setConfirmDel] = useState<Msg | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const [sheet, setSheet] = useState<null | "tips" | "more" | "report" | "block">(null);
  const [muted, setMuted] = useState(h.muted);
  const [older, setOlder] = useState(initial.length === UI.messagesPage);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const threadRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const add = useCallback((m: Msg) => setMsgs((list) => (list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [...list, m].sort(byTime))), []);

  // Stick to the bottom for new messages, but not when older ones are added at the top.
  const lastId = msgs[msgs.length - 1]?.id;
  useEffect(() => { threadRef.current?.scrollTo(0, threadRef.current.scrollHeight); }, [lastId]);

  async function loadOlder() {
    if (!msgs.length) return;
    setLoadingOlder(true);
    const el = threadRef.current; const before = el?.scrollHeight ?? 0;
    const { data } = await getClient().from("messages").select("id, sender_id, body, created_at, edited_at")
      .eq("conversation_id", conv).lt("created_at", msgs[0].created_at).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(UI.messagesPage);
    const rows = (data ?? []) as Msg[];
    setMsgs((list) => [...rows.filter((r) => !list.some((x) => x.id === r.id)), ...list].sort(byTime));
    setOlder(rows.length === UI.messagesPage);
    setLoadingOlder(false);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - before; });
  }

  // Mark read on open and whenever a message arrives; listen for new messages live.
  // Supabase only sends a request once it is awaited or .then() is called: a bare rpc() call does nothing.
  useEffect(() => {
    const sb = getClient();
    const markRead = () => { void sb.rpc("mark_read", { conv }).then(({ error }) => { if (error) console.error("mark_read", error.message); }); };
    markRead();
    const ch = sb.channel(`chat-${conv}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conv}` }, (p) => {
        add(p.new as Msg);
        markRead();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${conv}` }, (p) => add(p.new as Msg))
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [conv, add]);

  function grow() {
    const t = inputRef.current; if (!t) return;
    t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 120)}px`;
  }
  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const { data, error } = await getClient().from("messages").insert({ conversation_id: conv, sender_id: me, body }).select("id, sender_id, body, created_at, edited_at").single();
    setSending(false);
    if (error) return toast(friendly(error, "Message not sent. Please try again."));
    add(data as Msg);
    setText(""); requestAnimationFrame(grow);
  }
  async function saveEdit() {
    if (!editing) return;
    const body = editText.trim();
    const { error } = await getClient().rpc("edit_message", { p_id: editing.id, p_body: body });
    if (error) return toast(friendly(error));
    add({ ...editing, body, edited_at: new Date().toISOString() });
    setEditing(null);
  }
  async function doDelete() {
    if (!confirmDel) return;
    const id = confirmDel.id;
    const { error } = await getClient().rpc("delete_message", { p_id: id });
    if (error) return toast(friendly(error));
    setMsgs((list) => list.filter((x) => x.id !== id));
    setConfirmDel(null);
    toast("Message deleted");
  }
  async function toggleMute() {
    const next = !muted; setMuted(next); setSheet(null);
    await getClient().from("conversation_members").update({ muted: next }).eq("conversation_id", conv).eq("profile_id", me);
    toast(next ? "Chat muted. You won't get notifications." : "Notifications are back on.");
  }
  async function report(reason: string) {
    const { error } = await getClient().from("reports").insert({ reporter_id: me, target_type: "profile", target_id: h.other_id, reason: `${reason} (from chat ${conv})` });
    setSheet(null); toast(error ? friendly(error) : "Thanks. Our team will review this.");
  }
  async function block() {
    await getClient().from("blocks").insert({ blocker_id: me, blocked_id: h.other_id });
    router.push("/chats");
  }

  // Which messages start a new day ("Today", "Yesterday", ...).
  const dayBreaks = useMemo(() => {
    const out: Record<string, string> = {};
    let last = "";
    for (const m of msgs) { const d = dayLabel(m.created_at); if (d !== last) out[m.id] = d; last = d; }
    return out;
  }, [msgs]);

  return (
    <div className="app-frame">
      <header className="flex items-center gap-2.5 border-b border-line-soft bg-surface px-3.5 pb-3 pt-3.5">
        <Link href="/chats" aria-label="Back to chats" className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px]"><BackIcon /></Link>
        <Avatar id={h.other_id} name={h.display_name} url={photoUrl} size={44} radius={999} />
        <Link href={`/p/${h.other_id}`} className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[16px]">{h.display_name}</b>
          <span className="line-clamp-2 text-[12px] leading-snug text-muted">{h.subtitle}</span>
        </Link>
        <button aria-label="More options for this chat" onClick={() => setSheet("more")} className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px]"><MoreIcon /></button>
      </header>
      <div className="flex items-center gap-2 bg-green-tint px-4 py-2 text-[12px] text-ink">
        <span className="text-green"><ShieldIcon size={16} /></span>
        <span className="flex-1">Keep personal details private until you trust someone.</span>
        <button onClick={() => setSheet("tips")} className="min-h-11 whitespace-nowrap font-bold text-green">Safety tips</button>
      </div>

      <main ref={threadRef} aria-live="polite" className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-4 pb-4 pt-3.5">
        {older && <button onClick={loadOlder} disabled={loadingOlder} className="mb-1 self-center rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-bold text-green">{loadingOlder ? "Loading…" : "Load earlier messages"}</button>}
        {msgs.map((m, i) => {
          const day = dayBreaks[m.id];
          const mine = m.sender_id === me;
          // One time per run of messages (same person, within 5 minutes), inside the last bubble of the run.
          const next = msgs[i + 1];
          const last = !next || next.sender_id !== m.sender_id || !!dayBreaks[next.id] || new Date(next.created_at).getTime() - new Date(m.created_at).getTime() > 5 * 60_000;
          const stamp = (
            <span className={`ml-2 inline-block translate-y-[3px] whitespace-nowrap text-[11px] ${mine ? "text-white/90" : "text-muted"} ${last ? "" : "sr-only"}`}>
              <span className="sr-only">, </span>{time(m.created_at)}{m.edited_at ? " · edited" : ""}
            </span>
          );
          return (
            <div key={m.id} className={`contents`}>
              {day && <span className="self-center pb-1 pt-2 text-xs font-semibold text-muted">{day}</span>}
              {mine ? (
                <button onClick={() => setMsgMenu(m)} aria-haspopup="dialog"
                  className={`max-w-[78%] self-end whitespace-pre-wrap break-words rounded-[20px_20px_6px_20px] bg-green px-3.5 py-[9px] text-left text-[14px] leading-[1.45] text-white ${last ? "mb-1.5" : ""}`}>{m.body}{stamp}<span className="sr-only"> (yours, tap to edit or delete)</span></button>
              ) : (
                <div className={`max-w-[78%] self-start whitespace-pre-wrap break-words rounded-[20px_20px_20px_6px] border border-line-soft bg-surface px-3.5 py-[9px] text-[14px] leading-[1.45] ${last ? "mb-1.5" : ""}`}><LinkText text={m.body} />{stamp}</div>
              )}
            </div>
          );
        })}
        {msgs.length === 0 && (
          // An empty chat: say what connects you and offer an easy first line, instead of a blank screen.
          <div className="m-auto flex max-w-[320px] flex-col items-center gap-3 py-8 text-center">
            <Avatar id={h.other_id} name={h.display_name} url={photoUrl} size={64} radius={999} />
            <p className="m-0 text-[15px] font-bold">You and {h.first_name} are connected</p>
            {h.context && <p className="m-0 text-sm text-muted">{h.context}</p>}
            <div className="flex flex-col gap-2">
              {CHAT_STARTERS.map((x) => x.replace("{first}", h.first_name)).map((t) => (
                <button key={t} onClick={() => { setText(t); inputRef.current?.focus(); }}
                  className="min-h-11 rounded-[14px] border border-line bg-surface px-3.5 py-2 text-left text-[13px]">{t}</button>
              ))}
            </div>
          </div>
        )}
      </main>

      <div className="flex items-end gap-2 border-t border-line-soft bg-surface px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5">
        <label htmlFor="msgInput" className="sr-only">Message</label>
        <textarea id="msgInput" ref={inputRef} rows={1} maxLength={2000} value={text} placeholder="Write a message"
          onChange={(e) => { setText(e.target.value); grow(); }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          className="max-h-[120px] min-h-12 min-w-0 flex-1 resize-none rounded-[24px] border border-line bg-ground px-4 py-3 text-base leading-[1.4] outline-none focus:border-green" />
        <button aria-label={text.trim() ? "Send" : "Send (type something first)"} onClick={send} disabled={!text.trim() || sending} className="flex h-11 w-12 flex-none items-center justify-center rounded-full bg-green text-white disabled:bg-line disabled:text-muted"><ArrowIcon /></button>
      </div>
      <Sheet open={!!msgMenu} onClose={() => setMsgMenu(null)} label="Message options" title="Your message">
        <MenuItem onClick={() => { if (msgMenu) { setEditing(msgMenu); setEditText(msgMenu.body); } setMsgMenu(null); }}>Edit message</MenuItem>
        <MenuItem warn onClick={() => { setConfirmDel(msgMenu); setMsgMenu(null); }}>Delete message</MenuItem>
        <button onClick={() => setMsgMenu(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!editing} onClose={() => setEditing(null)} label="Edit message" title="Edit message">
        <label htmlFor="editMsg" className="sr-only">Message</label>
        <textarea id="editMsg" maxLength={2000} value={editText} onChange={(e) => setEditText(e.target.value)}
          className="min-h-[100px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-3.5 py-3 text-base outline-none focus:border-green" />
        <span className="text-xs text-muted">{h.first_name} will see that it was edited.</span>
        <button onClick={saveEdit} disabled={!editText.trim()} className="h-12 rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">Save</button>
        <button onClick={() => setEditing(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={!!confirmDel} onClose={() => setConfirmDel(null)} label="Delete message" title="Delete this message?">
        <span className="text-[14px] text-muted">It&apos;s removed for both of you. This can&apos;t be undone.</span>
        <button onClick={doDelete} className="h-12 rounded-[18px] bg-warn text-[16px] font-bold text-white">Delete</button>
        <button onClick={() => setConfirmDel(null)} className="h-11 text-sm font-bold text-green">Keep it</button>
      </Sheet>

      <SafetyTips open={sheet === "tips"} onClose={() => setSheet(null)} />
      <Sheet open={sheet === "more"} onClose={() => setSheet(null)} label={h.display_name} title={h.display_name}>
        <Link href={`/p/${h.other_id}`} className="flex min-h-[52px] items-center rounded-[14px] bg-ground px-3.5 text-base font-semibold">View profile</Link>
        <MenuItem onClick={toggleMute}>{muted ? "Unmute" : "Mute"}</MenuItem>
        <MenuItem warn onClick={() => setSheet("report")}>Report {h.display_name}</MenuItem>
        <MenuItem warn onClick={() => setSheet("block")}>Block {h.display_name}</MenuItem>
        <button onClick={() => setSheet(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={sheet === "report"} onClose={() => setSheet(null)} label={`Report ${h.display_name}`} title={`Report ${h.display_name}`}>
        <span className="text-[12px] text-muted">{h.first_name} won&apos;t know you reported them. In danger? Call 911 first.</span>
        {REASONS.map((r) => <MenuItem key={r} onClick={() => report(r)}>{r}</MenuItem>)}
        <button onClick={() => setSheet(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      <Sheet open={sheet === "block"} onClose={() => setSheet(null)} label={`Block ${h.display_name}`} title={`Block ${h.display_name}?`}>
        <span className="text-[14px] leading-normal text-muted">This chat closes for both of you and you won&apos;t see each other anywhere on Nayboro. {h.first_name} isn&apos;t told.</span>
        <button onClick={block} className="h-12 rounded-[18px] bg-warn text-base font-bold text-white">Block {h.display_name}</button>
        <button onClick={() => setSheet(null)} className="h-11 text-sm font-bold text-green">Cancel</button>
      </Sheet>
      {toastNode}
    </div>
  );
}
