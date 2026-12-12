"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getClient } from "@/lib/supabase/client";
import { UI } from "@/config/app";

/** Signs private avatar paths in the browser (for pages loaded after the first). */
export async function signPhotosClient(paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  if (!unique.length) return {} as Record<string, string>;
  const { data } = await getClient().storage.from("avatars").createSignedUrls(unique, UI.signedUrlSeconds);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

// Small building blocks shared by every screen. Styles copied from design/mockups.

const TONES = ["bg-green-tint text-green", "bg-blue-tint text-blue-text", "bg-pink-tint text-pink-text", "bg-yellow-tint text-yellow-text"];

/** Colour classes for a tone name stored in the database (topics.tone). */
export const TONE_CLASS: Record<string, string> = {
  green: "bg-green-tint text-green", blue: "bg-blue-tint text-blue-text", pink: "bg-pink-tint text-pink-text",
  purple: "bg-purple-tint text-purple-text", orange: "bg-orange-tint text-orange-text", yellow: "bg-yellow-tint text-yellow-text",
  grey: "bg-line-soft text-slate",
};

/** "Plays tennis" / "Goes running" / "Does yoga" / "Into book club", from the interest's verb in the database. */
export function doesLine(label: string, verbs: Record<string, string>) {
  return `${({ play: "Plays", go: "Goes", do: "Does" } as Record<string, string>)[verbs[label]] ?? "Into"} ${label.toLowerCase()}`;
}
/** "Both play tennis" / "Both go running" / "Both do yoga" / "Both into book club". */
export function bothLine(label: string, verbs: Record<string, string>) {
  return `Both ${({ play: "play", go: "go", do: "do" } as Record<string, string>)[verbs[label]] ?? "into"} ${label.toLowerCase()}`;
}

/** Stable color per person, like the mockups' .av.g/.b/.p/.y. */
export function toneFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

export function initials(name: string) {
  const parts = name.replace(/\./g, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function Avatar({ id, name, url, size = 48, radius = 16, anon = false }: { id: string; name: string; url?: string | null; size?: number; radius?: number; anon?: boolean }) {
  const style = { width: size, height: size, borderRadius: radius, fontSize: Math.round(size * 0.31) };
  if (anon) {
    return (
      <span style={style} className="flex flex-none items-center justify-center bg-line-soft text-slate">
        <MaskIcon size={Math.round(size * 0.5)} />
      </span>
    );
  }
  // Photo or initials, never both: initials show until the photo has loaded, and stay if it fails.
  return url ? <AvatarWithPhoto key={url} url={url} style={style} name={name} tone={toneFor(id)} /> : (
    <span style={style} className={`flex flex-none items-center justify-center overflow-hidden font-display font-extrabold ${toneFor(id)}`}>{initials(name)}</span>
  );
}

function AvatarWithPhoto({ url, style, name, tone }: { url: string; style: React.CSSProperties; name: string; tone: string }) {
  const [state, setState] = useState<"loading" | "ok" | "failed">("loading");
  // A cached image can finish loading before React hydrates, so onLoad never fires: check once after mount.
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (el?.complete) setState(el.naturalWidth > 0 ? "ok" : "failed");
  }, []);
  return (
    // The initials are the loading state, in the same circle; once the photo has loaded they are gone (a photo with a
    // see-through background must never show them through it), and the photo sits on a plain surface.
    <span style={style} className={`relative flex flex-none items-center justify-center overflow-hidden font-display font-extrabold ${state === "ok" ? "bg-surface" : tone}`}>
      {state !== "ok" && initials(name)}
      {state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
        <img ref={img} src={url} alt="" onLoad={() => setState("ok")} onError={() => setState("failed")}
          className={`absolute inset-0 h-full w-full object-cover object-[50%_30%] transition-opacity duration-200 ${state === "ok" ? "opacity-100" : "opacity-0"}`} />
      )}
    </span>
  );
}

// A bottom sheet that behaves as a real modal dialog for keyboards and screen readers: focus moves into it when it
// opens (to the selected option, else the first control), Tab and Shift+Tab stay inside it, and Escape (or closing
// it any way) puts focus back on whatever opened it.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function Sheet({ open, onClose, title, label, children }: { open: boolean; onClose: () => void; title?: React.ReactNode; label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const el = box.current;
    const items = () => Array.from(el?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((x) => x.offsetParent !== null);
    // Start on the selected option, else the first thing to act on (the close button only when it's all there is).
    (el?.querySelector<HTMLElement>('[aria-checked="true"], [aria-selected="true"]') ?? items().find((x) => !x.dataset.close) ?? items()[0] ?? el)?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close.current(); return; }
      if (e.key !== "Tab") return;
      const list = items();
      if (!list.length) { e.preventDefault(); return; }
      const first = list[0], last = list[list.length - 1], at = document.activeElement as HTMLElement | null;
      if (!el?.contains(at)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("keydown", k);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    // Phones: a sheet from the bottom. Laptops: a centred dialog. Both close with ✕, Escape or a tap outside.
    <div className="absolute inset-0 z-20 flex items-end bg-[rgba(23,32,27,.35)]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className="flex max-h-[88%] w-full flex-col gap-3 overflow-y-auto rounded-t-[28px] bg-surface px-4 pb-6 pt-2.5 outline-none">
        <div className="mx-auto mb-1 h-[5px] w-10 flex-none rounded bg-line" />
        <div className="flex items-start justify-between gap-3">
          {title ? <h3 className="m-0 font-display text-[20px] font-extrabold">{title}</h3> : <span />}
          <button type="button" data-close="1" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 flex h-11 w-11 flex-none items-center justify-center rounded-xl text-muted hover:bg-ground">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function MenuItem({ children, warn, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { warn?: boolean }) {
  return (
    <button {...p} className={`flex min-h-[52px] w-full items-center gap-3 rounded-[14px] px-3.5 text-left text-base font-semibold ${warn ? "bg-warn-tint text-warn" : "bg-ground"}`}>
      {children}
    </button>
  );
}

/** Toast at the bottom of the app frame. */
export function useToast(place: "bottom" | "top" = "bottom") {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  const node = msg ? (
    <div role="status" className={`absolute left-5 right-5 z-30 rounded-2xl bg-green px-3.5 py-3 text-sm font-semibold text-white ${place === "top" ? "top-3 shadow-lg" : "bottom-24"}`}>{msg}</div>
  ) : null;
  return [setMsg, node] as const;
}

export function Tag({ children, tone = "green", className = "" }: { children: React.ReactNode; tone?: "green" | "orange" | "blue" | "plain"; className?: string }) {
  const t = { green: "bg-green-tint text-green", orange: "bg-orange-tint text-orange-text", blue: "bg-blue-tint text-blue-text", plain: "bg-ground text-muted" }[tone];
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${t} ${className}`}>{children}</span>;
}

/** Shows our own database messages (limits, paused account) as-is; anything else gets a generic line. */
export function friendly(error: { message?: string } | null | undefined, fallback = "Something went wrong. Please try again.") {
  const m = error?.message ?? "";
  return /^(You |Your account is paused|New accounts can|Links to .+ allowed on Nayboro|The link must)/.test(m) ? m : fallback;
}

/** "2h ago", "Yesterday", "3 days ago". */
export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 172800) return "Yesterday";
  return `${Math.floor(s / 86400)} days ago`;
}

const svg = { "aria-hidden": true, fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;
export const BackIcon = () => <svg {...svg} width="20" height="20" viewBox="0 0 24 24" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>;
export const MoreIcon = () => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>;
export const SearchIcon = ({ size = 20 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>;
export const XIcon = ({ size = 18 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.2"><path d="M7 7l10 10M17 7L7 17" /></svg>;
export const PlusIcon = ({ size = 18 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.4"><path d="M12 5v14M5 12h14" /></svg>;
export const ArrowIcon = ({ size = 20 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.2"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const ClockIcon = ({ size = 15 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.2"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>;
export const ExternalIcon = ({ size = 15 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.2"><path d="M14 5h5v5M19 5l-8 8M17 14v4a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 18V8.5A1.5 1.5 0 0 1 6.5 7H10" /></svg>;
export const PinIcon = ({ size = 14 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.2"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
export const ShieldIcon = ({ size = 18, check = true }: { size?: number; check?: boolean }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z" />{check && <path d="M9 12l2 2 4-4" />}</svg>;
export const ChatIcon = ({ size = 20 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M4 5h16v11H9l-5 4z" /></svg>;
export const MaskIcon = ({ size = 16 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M3 10c0-1.7 2.5-3 9-3s9 1.3 9 3c0 3-2 5-4.5 5-1.8 0-2.7-1.3-4.5-1.3S9.3 15 7.5 15C5 15 3 13 3 10z" /></svg>;
export const FlagIcon = () => <svg {...svg} width="20" height="20" viewBox="0 0 24 24" strokeWidth="2"><path d="M5 21V4h11l-1.5 4L16 12H5" /></svg>;
export const BellIcon = ({ size = 20 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></svg>;
export const ChevronIcon = ({ size = 18 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M9 6l6 6-6 6" /></svg>;
export const PersonPlusIcon = ({ size = 22 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M19 8v6M16 11h6" /></svg>;
export const HeartIcon = ({ size = 17, filled = false }: { size?: number; filled?: boolean }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2" fill={filled ? "currentColor" : "none"}><path d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10z" /></svg>;
export const CopyIcon = ({ size = 16 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>;
export const ShareIcon = ({ size = 16 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>;
export const CalendarIcon = ({ size = 22 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></svg>;
export const ThumbIcon = ({ size = 22 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M7 11v9H4v-9zM7 11l4-7c1.4 0 2.3 1 2 2.4L12.4 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7" /></svg>;
export const BlockIcon = () => <svg {...svg} width="20" height="20" viewBox="0 0 24 24" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></svg>;


/**
 * A sideways-scrolling filter row with a visible cue: while more chips are off to the right, the edge fades and a
 * round "more" button scrolls the row along. Both go away at the end. One pattern for every filter row.
 */
export function ChipRow({ label, className = "", wrapClass = "", children }: { label?: string; className?: string; wrapClass?: string; children: React.ReactNode }) {
  // Phones: one row that scrolls sideways. Laptops (lg): the chips wrap onto more rows, so none is hidden.
  // Scrolls sideways; the right edge fades so the next chip peeks (no arrow button), and the selected chip is always
  // scrolled into view (after a reset or when it was picked off-screen).
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current, on = row?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (!row || !on) return;
    const r = row.getBoundingClientRect(), c = on.getBoundingClientRect();
    if (c.left < r.left || c.right > r.right - 24) row.scrollBy({ left: c.left - r.left - (r.width - c.width) / 2, behavior: "smooth" });
  });
  return (
    <div className={`relative ${wrapClass}`}>
      <div ref={ref} role={label ? "toolbar" : undefined} aria-label={label} className={`chip-row flex gap-2 overflow-x-auto ${className}`}>{children}<span aria-hidden="true" className="w-6 flex-none" /></div>
      {/* The fade is a plain overlay, not a CSS mask: iPhone Safari draws a masked scrolling row as a black bar. */}
      <span aria-hidden="true" className="chip-fade pointer-events-none absolute inset-y-0 right-0 w-9" />
    </div>
  );
}

/** A filter chip: a 34px pill inside a 44px tap area. */
export function Chip({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onClick} className="group flex h-11 flex-none items-center">
      <span className={`inline-flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold ${on ? "border-green bg-green text-white" : "border-line bg-surface text-ink"}`}>{children}</span>
    </button>
  );
}
// ───────── "Don't show this again" for tips (kept on this device) ─────────
const hideListeners = new Set<() => void>();
function isHidden(key: string) {
  try { return localStorage.getItem(`nayboro.hide.${key}`) === "1"; } catch { return false; }
}
/** [hidden, hide]: a tip the person closed stays closed on this device. */
export function useDismissed(key: string): [boolean, () => void] {
  const hidden = useSyncExternalStore(
    (cb) => { hideListeners.add(cb); return () => { hideListeners.delete(cb); }; },
    () => isHidden(key),
    () => false,
  );
  const hide = useCallback(() => {
    try { localStorage.setItem(`nayboro.hide.${key}`, "1"); } catch { /* private mode: hide for now only */ }
    hideListeners.forEach((l) => l());
  }, [key]);
  return [hidden, hide];
}
