"use client";

import { useState } from "react";
import { Sheet, ExternalIcon } from "@/components/ui";

// Same pattern as the database's link_domains(): http(s):// or www. links.
const LINK = /\b((?:https?:\/\/|www\.)[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:[/?#][^\s<>"']*)?)/gi;
const hrefOf = (raw: string) => (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(/[.,!?)]+$/, "");
const domainOf = (href: string) => { try { return new URL(href).hostname.replace(/^www\./, ""); } catch { return href; } };

// "@Priya S." / "@Priya": a mention, shown in bold (the database decides who can actually be mentioned).
const MENTION = /(@[A-Z][\p{L}'-]+(?: [A-Z]\.)?)/gu;
function withMentions(text: string, key: number) {
  const bits = text.split(MENTION);
  return bits.length === 1 ? text : bits.map((b, j) => (j % 2 === 1 ? <b key={`${key}-${j}`} className="font-bold text-green">{b}</b> : b));
}

/** Text a member wrote, with any links tappable. A link never opens straight away: a warning shows the real domain
 *  every time (members' links aren't checked by Nayboro), then it opens in a new tab with safe link settings. */
export function LinkText({ text }: { text: string }) {
  const [to, setTo] = useState<string | null>(null);
  const parts = text.split(LINK);
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? (
        <a key={i} href={hrefOf(p)} target="_blank" rel="noopener noreferrer nofollow ugc"
          onClick={(e) => { e.preventDefault(); setTo(hrefOf(p)); }} className="break-all font-semibold text-green underline">{p}</a>
      ) : withMentions(p, i)))}
      <Sheet open={!!to} onClose={() => setTo(null)} label="You're leaving Nayboro" title="You’re leaving Nayboro">
        {to && (
          <>
            <p className="m-0 text-[14px] leading-normal text-slate">A member shared this link. Nayboro doesn&apos;t check links, so only continue if you trust where it goes.</p>
            <span className="flex items-center gap-2 rounded-xl bg-ground px-3.5 py-3 text-[13px]">You&apos;re going to <b className="break-all">{domainOf(to)}</b></span>
            <a href={to} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={() => setTo(null)}
              className="flex h-12 items-center justify-center gap-2 rounded-[18px] bg-green text-[16px] font-bold text-white">Open link<ExternalIcon /></a>
            <button onClick={() => setTo(null)} className="h-11 rounded-[16px] border-2 border-line bg-surface text-[15px] font-bold">Cancel</button>
          </>
        )}
      </Sheet>
    </>
  );
}
