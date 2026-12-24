"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getClient } from "@/lib/supabase/client";
import { Avatar, XIcon, PersonPlusIcon, CalendarIcon, CopyIcon, ShareIcon, useToast, doesLine, signPhotosClient, ChipRow, Chip } from "@/components/ui";
import { SayHiSheet, helloStarters } from "@/components/SayHi";
import { UI } from "@/config/app";

export type Person = {
  id: string; display_name: string; photo_path: string | null; intro: string | null; area_name: string; shown_root: string | null;
  is_new: boolean; roots_match: string | null; shared_interests: string[]; interests: string[]; score: number; joined_at: string;
};
export type Hello = { id: string; from_id: string; display_name: string; photo_path: string | null; shown_root: string | null; message: string; common: string };
export type Counts = { city: string; city_count: number | null; region: string; region_count: number | null };

type Verbs = Record<string, string>;

/** The teal line on a suggestion: what you share ("Also from Jaipur · Tennis"). */
function shareLine(p: Person, verbs: Verbs): string {
  const out: string[] = [];
  if (p.roots_match?.startsWith("city:")) out.push(`Also from ${p.roots_match.slice(5)}`);
  else if (p.roots_match?.startsWith("region:")) out.push(`Also from ${p.roots_match.slice(7)}`);
  for (const i of p.shared_interests.slice(0, out.length ? 1 : 2)) out.push(out.length ? i : doesLine(i, verbs));
  return out.join(" · ");
}
/** "New this week" / "Joined 2 weeks ago" / "Joined in March". */
function joinedLine(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 7) return "New this week";
  if (days < 30) return `Joined ${Math.floor(days / 7)} ${days < 14 ? "week" : "weeks"} ago`;
  return `Joined in ${new Date(iso).toLocaleString("en-US", { month: "long" })}`;
}
/** "From Gujarat · Plano": hometown at the level its owner chose, and the city they live in (Dec 19 review). */
const fromLine = (p: Person) => [p.shown_root ? `From ${p.shown_root}` : null, p.area_name].filter(Boolean).join(" · ") || null;

const noSubscribe = () => () => {};

export function PeopleClient({ initial, hellos, counts, area, metro, myInterests, photos: initialPhotos, verbs, inviteBase, chatCount = 0 }: {
  /** How many chats you have: when People is empty, "Open Chats" is the next step. */
  chatCount?: number;
  initial: Person[]; hellos: Hello[]; counts: Counts | null; area: string; metro: string; myInterests: string[]; photos: Record<string, string>; verbs: Verbs;
  /** Where invites point (the public site when this is the private beta); empty = this site. */
  inviteBase: string;
}) {
  const [toast, toastNode] = useToast();
  const [chip, setChip] = useState("foryou");
  const [people, setPeople] = useState(initial);
  const [photos, setPhotos] = useState(initialPhotos);
  const [more, setMore] = useState(initial.length === UI.peoplePage);
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [lastHidden, setLastHidden] = useState<string | null>(null);
  const [sayHiTo, setSayHiTo] = useState<Person | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  // People who already said hi to you are in Chats (New hi), not here.
  const helloFrom = useMemo(() => new Set(chip === "foryou" ? hellos.map((x) => x.from_id) : []), [hellos, chip]);

  const newCount = initial.filter((p) => p.is_new).length;
  const chips: [string, string][] = [["foryou", "For you"]];
  if (newCount) chips.push(["new", "New"]);
  // "Same hometown" lists people who share your city or state (only when 5+ of them, rule 4).
  // Also when a link asked for it (Explore's roots card, Activity): the link must never land on a missing filter.
  if (counts?.region_count || chip === "region") chips.push(["region", "Same hometown"]);
  myInterests.slice(0, UI.peopleChips).forEach((i) => chips.push([i, i]));

  const suggestions = useMemo(
    () => (chip === "foryou" ? people.filter((p) => p.score > 1 && !hidden.includes(p.id) && !helloFrom.has(p.id)).slice(0, Math.min(UI.suggestions, 10)) : []),
    [chip, people, hidden, helloFrom],
  );
  const list = useMemo(() => {
    const s = new Set(suggestions.map((p) => p.id));
    // Newest first.
    return people.filter((p) => !s.has(p.id) && !hidden.includes(p.id) && !helloFrom.has(p.id))
      .sort((a, b) => b.joined_at.localeCompare(a.joined_at));
  }, [people, suggestions, hidden, helloFrom]);

  const titles: Record<string, string> = {
    foryou: "MORE PEOPLE NEAR YOU", new: "JUST JOINED", region: "SAME HOMETOWN",
  };
  const title = titles[chip] ?? `${({ play: "PLAY", go: "GO", do: "DO" } as Record<string, string>)[verbs[chip]] ?? "INTO"} ${chip.toUpperCase()} NEAR YOU`;

  async function load(next: string, offset: number) {
    setLoading(true);
    const { data, error } = await getClient().rpc("people_for_me", { p_filter: next === "foryou" ? null : next, p_limit: UI.peoplePage, p_offset: offset });
    setLoading(false);
    if (error) return toast("Couldn't load people. Please try again.");
    const rows = (data ?? []) as Person[];
    const signed = await signPhotosClient(rows.map((r) => r.photo_path));
    setPhotos((ph) => ({ ...ph, ...signed }));
    setPeople((prev) => (offset === 0 ? rows : [...prev, ...rows]));
    setMore(rows.length === UI.peoplePage);
  }
  // /people?chip=region (from "See them" on Explore and Activity) opens on that filter.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("chip");
    if (!want || want === "foryou") return;
    const t = setTimeout(() => { if (want === "region" || chips.some(([k]) => k === want)) pick(want); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);
  function pick(next: string) {
    setChip(next);
    // Keep the filter in the address, so a reload or a shared link opens on it.
    const u = new URL(window.location.href);
    if (next === "foryou") u.searchParams.delete("chip"); else u.searchParams.set("chip", next);
    window.history.replaceState(window.history.state, "", u);
    setPeople([]);
    load(next, 0);
  }
  async function hide(id: string) {
    setHidden((h) => [...h, id]); setLastHidden(id);
    const me = (await getClient().auth.getSession()).data.session!.user.id;
    await getClient().from("hidden_suggestions").insert({ profile_id: me, hidden_id: id });
  }
  async function undo() {
    if (!lastHidden) return;
    const id = lastHidden; setHidden((h) => h.filter((x) => x !== id)); setLastHidden(null);
    await getClient().from("hidden_suggestions").delete().eq("hidden_id", id);
  }
  // One invite action everywhere: the link is shown, and Copy / Share are separate, labelled choices.
  // Invites always go to the public site (the beta site is private: friends couldn't get in there).
  const origin = useSyncExternalStore(noSubscribe, () => location.origin, () => "");
  const base = inviteBase || origin;
  // Your personal link (/r/CODE): whoever joins through it is counted as yours (Dec 19).
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => { void getClient().rpc("my_invite_code").then(({ data }) => { if (typeof data === "string") setCode(data); }); }, []);
  const inviteUrl = base ? (code ? `${base}/r/${code}` : `${base}/?ref=invite`) : "";
  const inviteText = `Join me on Nayboro to meet people from ${counts?.city ?? "home"} around ${metro}: ${inviteUrl}`;
  async function copyInvite() {
    try { await navigator.clipboard.writeText(inviteText); toast("Link copied"); } catch { toast("Couldn't copy. Press and hold the link to copy it."); }
  }
  async function shareInvite() {
    // Phones open their share sheet; computers without one copy the link instead.
    if (!("share" in navigator)) return copyInvite();
    try { await navigator.share({ title: "Nayboro", text: inviteText, url: inviteUrl }); } catch { /* closed */ }
  }

  return (
    <>
      <ChipRow label="Filter people" wrapClass="-mt-1" className="px-4 pb-1">
        {/* Two ways to look: For you / New change the order; the rest narrow the list. A divider keeps them apart. */}
        {chips.map(([k, label], n) => (
          <span key={k} className="contents">
            {n > 0 && (chips[n - 1][0] === "foryou" || chips[n - 1][0] === "new") && k !== "new" && <span aria-hidden="true" className="my-auto h-6 w-px flex-none bg-line" />}
            <Chip on={chip === k} onClick={() => pick(k)}>{label}</Chip>
          </span>
        ))}
      </ChipRow>

      <main className="flex flex-1 flex-col gap-3 px-4 pb-6 pt-1.5">
        {chip === "foryou" && suggestions.length > 0 && (
          <section aria-label="Suggested for you" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-xs font-bold tracking-[1px] text-muted">SUGGESTED FOR YOU</h2>
              {suggestions.length > 1 && <span className="text-[12px] text-muted">Swipe for more</span>}
            </div>
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1.5 pt-0.5">
              {suggestions.map((p) => {
                const isSent = sent.includes(p.id);
                return (
                  <div key={p.id} className="relative flex min-h-[210px] w-[176px] flex-none snap-start flex-col gap-2.5 rounded-[20px] border border-line-soft bg-surface p-3.5 shadow-[0_4px_14px_rgba(7,91,97,0.08)]">
                    <button onClick={() => hide(p.id)} aria-label={`Not interested in ${p.display_name}`} className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-xl text-muted"><XIcon size={15} /></button>
                    <Link href={`/p/${p.id}`} className="flex flex-col gap-1.5">
                      <Avatar id={p.id} name={p.display_name} url={p.photo_path ? photos[p.photo_path] : null} size={52} radius={999} />
                      <span className="flex flex-col">
                        <b className="truncate text-[14px]">{p.display_name}</b>
                        {fromLine(p) && <span className="truncate text-[12px] text-muted">{fromLine(p)}</span>}
                        <span className="line-clamp-2 min-h-8 text-[12px] font-semibold leading-4 text-green">{shareLine(p, verbs)}</span>
                        {p.interests.length > 0 && <span className="line-clamp-2 min-h-8 text-[12px] leading-4 text-muted">{p.interests.join(" · ")}</span>}
                      </span>
                    </Link>
                    {isSent
                      ? <span className="mt-auto flex h-11 items-center justify-center rounded-xl bg-line-soft text-[13px] font-bold text-muted">Hi sent</span>
                      : <button onClick={() => setSayHiTo(p)} className="mt-auto flex h-11 items-center justify-center rounded-xl bg-green text-[13px] font-bold text-white">Say hi</button>}
                  </div>
                );
              })}
            </div>
            {lastHidden && (
              <div className="flex items-center justify-between rounded-[14px] border border-dashed border-dash bg-surface py-1 pl-3 pr-1.5">
                <span className="text-[12px] text-muted">Hidden. We&apos;ll suggest fewer like that.</span>
                <button onClick={undo} className="min-h-11 px-2.5 text-[12px] font-bold text-green">Undo</button>
              </div>
            )}
          </section>
        )}

        {(list.length > 0 || loading) && (
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-xs font-bold tracking-[1px] text-muted">{title}</h2>
            <span className="text-[12px] text-muted">Newest first</span>
          </div>
        )}
        {list.length > 0 && (
          <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface [&>*+*]:border-t [&>*+*]:border-line-soft">
            {list.map((p) => (
              <div key={p.id} className="flex items-center gap-3 px-4 py-4">
              <Link href={`/p/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar id={p.id} name={p.display_name} url={p.photo_path ? photos[p.photo_path] : null} size={52} radius={999} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="text-[15px]">{p.display_name}</b>
                  <span className="text-[13px] text-muted">{[fromLine(p), joinedLine(p.joined_at)].filter(Boolean).join(" · ")}</span>
                  {p.interests.length > 0 && <span className="truncate text-[13px]">{p.interests.join(" · ")}</span>}
                </span>
              </Link>
              {sent.includes(p.id)
                ? <span className="flex h-11 flex-none items-center rounded-full bg-line-soft px-4 text-[13px] font-bold text-muted">Hi sent</span>
                : <button onClick={() => setSayHiTo(p)} className="flex h-11 flex-none items-center rounded-full bg-green px-4 text-[13px] font-bold text-white">Say hi</button>}
              </div>
            ))}
          </div>
        )}
        {loading && (
          <div role="status" aria-label="Loading people" className="late overflow-hidden rounded-[20px] border border-line-soft bg-surface">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3 border-t border-line-soft px-4 py-3 first:border-t-0">
                <span className="h-11 w-11 flex-none animate-pulse rounded-full bg-line-soft motion-reduce:animate-none" />
                <span className="flex flex-1 flex-col gap-1.5"><span className="h-3.5 w-28 animate-pulse rounded bg-line-soft motion-reduce:animate-none" /><span className="h-3 w-44 animate-pulse rounded bg-line-soft motion-reduce:animate-none" /></span>
              </div>
            ))}
          </div>
        )}
        {more && !loading && (
          <button onClick={() => load(chip, people.length)} className="h-11 rounded-2xl border-2 border-line bg-surface text-sm font-bold text-green">Show more people</button>
        )}

        {/* End of the list. Empty: one short line and one clear next step (all people, or events when there's no one
            new); inviting is always there as the second choice. */}
        {!more && !loading && (() => {
          const empty = !list.length && !suggestions.length;
          const filtered = chip !== "foryou";
          return (
            <section aria-label={empty ? "Meet people" : "Invite friends"} className="flex flex-col gap-3 rounded-[20px] border border-line-soft bg-surface p-3.5">
              {/* Design, Dec 10: an icon tile, the line and why, then Copy link | Share side by side. */}
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-orange-tint text-orange-text"><PersonPlusIcon size={20} /></span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-[15px]">{empty && !filtered ? "Meet people from your hometown, right in your neighborhood" : filtered ? "See everyone near you" : "Grow your circle"}</b>
                  <span className="text-[13px] leading-snug text-muted">
                    Say hi, join events, explore your community.
                  </span>
                </span>
              </div>
              {empty && !filtered && (
                <div className="grid grid-cols-2 gap-3">
                  <Link href="/people" className="flex flex-col items-center gap-1 rounded-[18px] border border-line-soft p-4 text-center">
                    <span className="text-green"><PersonPlusIcon size={28} /></span>
                    <b className="text-[13px]">Say hi</b><span className="text-[11px] text-muted">Meet neighbors</span>
                  </Link>
                  <Link href="/explore?tab=events" className="flex flex-col items-center gap-1 rounded-[18px] border border-line-soft p-4 text-center">
                    <span className="text-orange-text"><CalendarIcon size={28} /></span>
                    <b className="text-[13px]">Events</b><span className="text-[11px] text-muted">Near you</span>
                  </Link>
                </div>
              )}
              {/* The first button is always the next step that can lead to a person. */}
              {empty && filtered && <button onClick={() => pick("foryou")} className="flex h-11 items-center justify-center rounded-[14px] bg-green text-[15px] font-bold text-white">See all people</button>}
              {empty && !filtered && chatCount > 0 && <Link href="/chats" className="flex h-11 items-center justify-center rounded-[14px] bg-green text-[15px] font-bold text-white">Open Chats</Link>}
              <div className="grid grid-cols-2 gap-2">
                <button onClick={copyInvite} className="flex h-11 items-center justify-center gap-2 rounded-[14px] border-2 border-line bg-surface text-[14px] font-bold"><CopyIcon />Copy link</button>
                <button onClick={shareInvite} className={`flex h-11 items-center justify-center gap-2 rounded-[14px] text-[14px] font-bold ${empty && (filtered || chatCount) ? "border-2 border-line bg-surface" : "bg-green text-white"}`}><ShareIcon />{empty && !filtered ? "Invite friends" : "Share"}</button>
              </div>
              {empty && !filtered && <Link href="/explore" className="flex h-11 items-center justify-center rounded-full border-2 border-line text-[14px] font-bold">Explore your community</Link>}
            </section>
          );
        })()}
      </main>
      {sayHiTo && (
        <SayHiSheet open onClose={() => setSayHiTo(null)} to={sayHiTo.id} first={sayHiTo.display_name.split(" ")[0]} toast={toast}
          starters={helloStarters({ first: sayHiTo.display_name.split(" ")[0], shared_interests: sayHiTo.shared_interests, roots_match: sayHiTo.roots_match }, area, counts?.region ?? "home", verbs)}
          onSent={() => { setSent((x) => [...x, sayHiTo.id]); setSayHiTo(null); }} />
      )}
      {toastNode}
    </>
  );
}
