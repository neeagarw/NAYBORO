"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getClient } from "@/lib/supabase/client";
import { Avatar, ShieldIcon, useToast, signPhotosClient } from "@/components/ui";
import { UI } from "@/config/app";
import { SafetyTips } from "@/components/SafetyTips";

export type Hello = { id: string; from_id: string; display_name: string; photo_path: string | null; shown_root: string | null; message: string | null; common: string };
export type Chat = { conversation_id: string; other_id: string; display_name: string; photo_path: string | null; last_body: string | null; last_from_me: boolean; last_at: string; unread: boolean; muted: boolean; opened?: boolean };
export type Sent = { id: string; to_id: string; display_name: string; photo_path: string | null };

/** "10:42 AM", "Yesterday", "Mon", "Nov 3". */
export function when(iso: string) {
  const d = new Date(iso), now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days === 0) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function ChatsClient({ me, hellos, chats: initialChats, sent, photos: initialPhotos }: { me: string; hellos: Hello[]; chats: Chat[]; sent: Sent[]; photos: Record<string, string> }) {
  const router = useRouter();
  const [toast, toastNode] = useToast();
  const [gone, setGone] = useState<string[]>([]);
  const [tips, setTips] = useState(false);
  const [chats, setChats] = useState(initialChats);
  const [photos, setPhotos] = useState(initialPhotos);
  const [more, setMore] = useState(initialChats.length === UI.chatsPage);

  // Live updates, scoped to this person: hellos sent to me, and messages in my own chats only
  // (never a subscription to the whole messages table).
  const convIds = initialChats.slice(0, 100).map((c) => c.conversation_id).join(",");
  useEffect(() => {
    const sb = getClient();
    let ch = sb.channel(`chats-${me}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "hellos", filter: `to_id=eq.${me}` }, () => router.refresh());
    if (convIds) ch = ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=in.(${convIds})` }, () => router.refresh());
    ch.subscribe();
    return () => { sb.removeChannel(ch); };
  }, [router, me, convIds]);

  async function loadMore() {
    const { data } = await getClient().rpc("my_chats", { p_limit: UI.chatsPage, p_offset: chats.length });
    const rows = (data ?? []) as Chat[];
    setPhotos({ ...photos, ...(await signPhotosClient(rows.map((r) => r.photo_path))) });
    setChats([...chats, ...rows]);
    setMore(rows.length === UI.chatsPage);
  }

  async function accept(h: Hello) {
    const { data, error } = await getClient().rpc("accept_hello", { h: h.id });
    if (error) return toast("Couldn't accept. Please try again.");
    toast(`You and ${h.display_name.split(" ")[0]} can chat now`);
    router.push(`/chats/${data}`);
  }
  async function notNow(h: Hello) {
    setGone((g) => [...g, h.id]);
    await getClient().from("hellos").update({ status: "not_now", responded_at: new Date().toISOString() }).eq("id", h.id);
    router.refresh();
  }

  const waiting = hellos.filter((h) => !gone.includes(h.id));
  return (
    <main className="flex flex-1 flex-col gap-3 px-4 pb-5 pt-1.5">
      {waiting.length > 0 && <h2 className="m-0 text-xs font-bold tracking-[1px] text-muted">NEW HI · {waiting.length}</h2>}
      {waiting.map((h) => (
        <section key={h.id} aria-label={`${h.display_name} said hi`} className="flex flex-col gap-3 rounded-[20px] border border-line-soft bg-surface p-3.5">
          <Link href={`/p/${h.from_id}`} className="flex items-start gap-3">
            <Avatar id={h.from_id} name={h.display_name} url={h.photo_path ? photos[h.photo_path] : null} size={48} radius={999} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[15px]"><b>{h.display_name}</b>{h.shown_root && <span className="text-[13px] text-muted"> · From {h.shown_root}</span>}</span>
              {h.message ? <span className="text-[14px] leading-[1.4]">&ldquo;{h.message}&rdquo;</span> : <span className="text-[13px] text-green">{h.common}</span>}
            </span>
          </Link>
          {/* "Not now" is silent: the sender is never told. */}
          <div className="grid grid-cols-2 gap-2.5">
            <button onClick={() => notNow(h)} className="h-11 rounded-[14px] border-2 border-line bg-surface text-[14px] font-bold">Not now</button>
            <button onClick={() => accept(h)} className="h-11 rounded-[14px] bg-green text-[14px] font-bold text-white">Accept</button>
          </div>
        </section>
      ))}

      <h2 className="m-0 text-xs font-bold tracking-[1px] text-muted">MESSAGES</h2>
      {chats.length === 0 && (
        <section aria-label="Start a chat" className="flex flex-col items-center gap-3 rounded-[24px] border border-line-soft bg-surface p-6 text-center">
          <span aria-hidden="true" className="flex -space-x-3">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-green-tint text-[20px] font-bold text-green ring-4 ring-surface">P</span>
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-tint text-[20px] font-bold text-orange-text ring-4 ring-surface">R</span>
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-tint text-[20px] font-bold text-orange-text ring-4 ring-surface">A</span>
          </span>
          <b className="text-[19px] leading-snug">Your first chat starts with a hi</b>
          <span className="text-[14px] leading-relaxed text-muted">People from your hometown are nearby. Say hi, chat opens when they accept.</span>
          <Link href="/people" className="mt-1 flex h-12 w-full items-center justify-center rounded-full bg-green text-[15px] font-bold text-white">Find people near you</Link>
        </section>
      )}
      {chats.length > 0 && (
        <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface [&>*+*]:border-t [&>*+*]:border-line-soft">
          {chats.map((c) => (
            <Link key={c.conversation_id} href={`/chats/${c.conversation_id}`} className="flex items-center gap-3 px-4 py-3">
              <Avatar id={c.other_id} name={c.display_name} url={c.photo_path ? photos[c.photo_path] : null} size={48} radius={999} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center justify-between gap-2.5"><b className="text-[15px]">{c.display_name}</b>{<span className={`text-[12px] ${c.unread ? "font-semibold text-green" : "text-muted"}`}>{when(c.last_at)}</span>}</span>
                <span className="flex items-center gap-2">
                  {c.last_body ? (
                    <span className={`min-w-0 flex-1 truncate text-[14px] ${c.unread ? "font-semibold text-ink" : "text-muted"}`}>{`${c.last_from_me ? "You: " : ""}${c.last_body}`}</span>
                  ) : (
                    c.opened
                      ? <span className="min-w-0 flex-1 truncate text-[14px] text-muted">No messages yet</span>
                      : <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-green">New chat · say hello</span>
                  )}
                  {c.unread && <span className="h-2.5 w-2.5 flex-none rounded-full bg-orange" aria-label="Unread" />}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {more && <button onClick={loadMore} className="h-11 rounded-2xl border-2 border-line bg-surface text-sm font-bold text-green">Show older chats</button>}

      {sent.length > 0 && <h2 className="m-0 text-xs font-bold tracking-[1px] text-muted">WAITING FOR A REPLY</h2>}
      {sent.length > 0 && (
        <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface [&>*+*]:border-t [&>*+*]:border-line-soft">
          {sent.map((s) => (
            <Link key={s.id} href={`/p/${s.to_id}`} className="flex items-center gap-3 px-4 py-3">
              <Avatar id={s.to_id} name={s.display_name} url={s.photo_path ? photos[s.photo_path] : null} size={52} radius={999} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5"><b className="text-[15px]">{s.display_name}</b><span className="truncate text-[13px] text-muted">Hi sent. The chat opens if they accept.</span></span>
            </Link>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 px-1 text-[12px] leading-[1.45] text-muted">
        <span className="text-green"><ShieldIcon size={16} /></span>
        <span className="flex-1">Keep personal details private until you trust someone.</span>
        <button onClick={() => setTips(true)} className="min-h-11 whitespace-nowrap font-bold text-green">Safety tips</button>
      </div>
      <SafetyTips open={tips} onClose={() => setTips(false)} />
      {toastNode}
    </main>
  );
}
