"use client";

import { useState, useSyncExternalStore } from "react";

/** Share the guide: native share sheet where available, copy-link everywhere else. */
export function ShareGuide({ className = "" }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = "https://nayboro.com/dfwguide";
    const data = { title: "New in DFW: Your First 30 Days", text: "A practical guide for desi students and families moving to Dallas-Fort Worth, from the team at Nayboro.", url };
    if (navigator.share) {
      try { await navigator.share(data); return; } catch { /* user closed the sheet */ return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* clipboard unavailable */ }
  }
  return (
    <button type="button" onClick={share} className={`inline-flex min-h-12 items-center justify-center rounded-[16px] px-6 text-[16px] font-bold ${className}`}>
      {copied ? "Link copied ✓" : "Share this guide"}
    </button>
  );
}

const WEEKS: { week: string; title: string; tint: string; items: string[] }[] = [
  { week: "Week 1", title: "Settle in", tint: "bg-orange-tint", items: ["Phone number and bank account", "Health insurance questions answered", "TollTag, or a transit plan", "One desi grocery store you like"] },
  { week: "Week 2", title: "Make it official", tint: "bg-green-tint", items: ["School zone confirmed by the district", "Licence appointment booked", "Car registration documents ready", "First faith, class or community visit"] },
  { week: "Week 3", title: "Meet people", tint: "bg-green-tint", items: ["Go back to the same place", "Say hi to someone from your hometown on Nayboro", "Make one specific weekend plan"] },
  { week: "Week 4", title: "Feel at home", tint: "bg-orange-tint", items: ["Two or three people you can text", "One place your family enjoys on weekends", "Answer a question from someone newer than you"] },
];

const KEY = "nayboro-dfwguide-checklist";

/** The 30-day checklist, tickable, remembered on this device only. */
let cache: Record<string, boolean> | null = null;
const listeners = new Set<() => void>();
function readDone(): Record<string, boolean> {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, boolean>; } catch { cache = {}; }
  return cache ?? EMPTY;
}
const EMPTY: Record<string, boolean> = {};

export function Checklist() {
  const done = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    readDone,
    () => EMPTY,
  );
  function toggle(id: string) {
    cache = { ...readDone(), [id]: !readDone()[id] };
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode */ }
    listeners.forEach((cb) => cb());
  }
  const total = WEEKS.reduce((n, w) => n + w.items.length, 0);
  const count = Object.values(done).filter(Boolean).length;
  return (
    <div>
      <p className="text-[15px] font-semibold text-teal" aria-live="polite">
        {count === 0 ? "Tap a box as you finish each step. Your ticks stay on this phone." : count === total ? "All 30 days done. Welcome home. 🎉" : `${count} of ${total} done. Keep going.`}
      </p>
      <div className="mt-5 grid gap-8 sm:grid-cols-2">
        {WEEKS.map((w) => (
          <div key={w.week}>
            <div className={`rounded-[20px] ${w.tint} px-5 py-4`}>
              <p className="text-[14px] font-bold text-teal">{w.week}</p>
              <h3 className="font-display text-[26px] font-extrabold leading-tight">{w.title}</h3>
            </div>
            <ul className="mt-2 divide-y divide-line-soft">
              {w.items.map((item) => {
                const id = `${w.week}-${item}`;
                const checked = !!done[id];
                return (
                  <li key={id}>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2.5 text-[16px] leading-snug">
                      <input type="checkbox" checked={checked} onChange={() => toggle(id)} className="h-6 w-6 shrink-0 accent-teal" />
                      <span className={checked ? "text-muted line-through" : ""}>{item}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
