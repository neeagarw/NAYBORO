import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { APP } from "@/config/app";

/**
 * Public landing page, open to everyone: hometown hero, three plain benefits,
 * one call to action. Responsive by design: stacked and thumb-first on phones,
 * wider hero and three-column benefits on desktop.
 */
export function Welcome({ year }: { year?: number }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-ink">
      <section className="relative overflow-hidden bg-[linear-gradient(160deg,#176f68_0%,#0f5f59_58%,#0c554f_100%)] text-white">
        <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-white/5 lg:h-[28rem] lg:w-[28rem]" />
        <span aria-hidden="true" className="pointer-events-none absolute -left-32 top-44 h-64 w-64 rounded-full bg-black/5 lg:h-96 lg:w-96" />
        <div className="relative mx-auto w-full max-w-6xl px-5 pt-5 sm:px-8 lg:px-10 lg:pt-7">
          <header className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-display text-[19px] font-extrabold tracking-[-0.4px] text-white lg:text-[21px]">
              <LogoMark size={34} left="#F2876B" right="#FFF3E4" />
              nayboro
            </span>
            <Link href="/login" className="inline-flex min-h-12 items-center px-2 text-[15px] font-bold text-white lg:text-base">
              Log in
            </Link>
          </header>

          <div className="mx-auto max-w-3xl pt-9 text-left sm:text-center lg:pt-14">
            <h1 className="font-display text-[43px] font-extrabold leading-[1.04] tracking-[-1.4px] sm:text-6xl lg:text-7xl lg:tracking-[-2.4px]">
              Meet people from
              <br />
              your hometown.
            </h1>
            <p className="mt-4 text-[18px] font-bold leading-snug text-[#F6C453] sm:text-xl lg:mt-5 lg:text-2xl">
              They may already be your neighbors.
            </p>
          </div>

          <NeighborIllustration />
        </div>
      </section>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-8 pt-7 sm:px-8 lg:px-10 lg:pb-10 lg:pt-10">
        <div className="grid gap-5 sm:grid-cols-3 sm:gap-6 lg:gap-8">
          <Feature tileClassName="bg-[#FDE7E0] text-[#B0472B]" title="Find your people" text="See who lives close by and say hello." icon={<PeopleIcon />} />
          <Feature tileClassName="bg-[#FFF0C9] text-[#8A5A00]" title="Local events" text="Festivals and community events near you." icon={<CalendarIcon />} />
          <Feature tileClassName="bg-[#E0EFEC] text-[#175654]" title="Ask anything" text="Doctors, schools, groceries, anything local." icon={<ChatIcon />} />
        </div>

        <div className="mx-auto mt-8 w-full max-w-xl text-center lg:mt-10">
          <Link href="/login?next=%2Fsetup" className="flex h-14 w-full items-center justify-center rounded-[18px] bg-teal text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(23,86,84,0.22)] transition hover:bg-teal-dark lg:h-16 lg:text-lg">
            Get started
          </Link>
          <p className="mt-4 text-[13px] text-muted lg:text-sm">Free · 18+ · Your exact location is never shared</p>
        </div>

        <footer className="mt-auto pt-10 text-center text-[13px] leading-7 text-muted lg:pt-12 lg:text-sm">
          <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <Link href="/dfwguide" className="inline-flex min-h-11 items-center font-semibold text-teal underline decoration-1 underline-offset-4">New in DFW guide</Link>
            <Link href="/help" className="inline-flex min-h-11 items-center font-semibold text-teal underline decoration-1 underline-offset-4">Help</Link>
            <Link href="/guidelines" className="inline-flex min-h-11 items-center font-semibold text-teal underline decoration-1 underline-offset-4">Guidelines</Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center font-semibold text-teal underline decoration-1 underline-offset-4">Terms</Link>
          </nav>
          <nav aria-label="More footer links" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <Link href="/privacy" className="inline-flex min-h-11 items-center font-semibold text-teal underline decoration-1 underline-offset-4">Privacy</Link>
            <a href={`mailto:${APP.contactEmail}`} className="inline-flex min-h-11 items-center font-semibold text-teal underline decoration-1 underline-offset-4">{APP.contactEmail}</a>
            <a href={APP.instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-teal underline decoration-1 underline-offset-4">Instagram</a>
          </nav>
          <p className="mt-1">© {year ?? new Date().getFullYear()} Nayboro, Dallas, Texas</p>
        </footer>
      </main>
    </div>
  );
}

function Feature({ tileClassName, title, text, icon }: { tileClassName: string; title: string; text: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4 sm:flex-col sm:items-center sm:text-center lg:gap-5">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl lg:h-14 lg:w-14 ${tileClassName}`}>{icon}</span>
      <span>
        <span className="block font-display text-[17px] font-extrabold leading-tight lg:text-lg">{title}</span>
        <span className="mt-1 block text-[15px] leading-snug text-muted lg:text-base">{text}</span>
      </span>
    </div>
  );
}

function PeopleIcon() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3.5 19c.7-3 2.8-4.5 5.5-4.5S13.8 16 14.5 19" />
      <path d="M16 5.2a3.5 3.5 0 0 1 0 6.1M17.8 14.8c1.5.7 2.4 2.1 2.8 4.2" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <path d="M8 14h.01M12 14h.01M16 14h.01" strokeWidth="3" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5c-1.2 0-2.4-.3-3.4-.8L4 19.5l1.4-4.4A7.5 7.5 0 1 1 20 11.5Z" />
      <path d="M8.5 10.5h7M8.5 13.5h4.5" />
    </svg>
  );
}

/** A warm row of neighbors along the bottom edge of the hero. Decorative only. */
function NeighborIllustration() {
  return (
    <svg aria-hidden="true" className="mx-auto mt-7 block h-auto w-full max-w-[620px] lg:mt-9 lg:max-w-[760px]" viewBox="0 0 640 190" role="presentation">
      <Person x={92} skin="#8D5524" hair="#1F2937" shirt="#F6C453" hairStyle="short" />
      <Person x={190} skin="#C68642" hair="#2B4C9B" shirt="#2F6F6A" hairStyle="turban" beard />
      <Person x={320} skin="#F1C27D" hair="#111827" shirt="#FFF3E4" hairStyle="bun" />
      <Person x={448} skin="#E0AC69" hair="#F59E0B" shirt="#F2876B" hairStyle="cap" />
      <Person x={548} skin="#6B3F22" hair="#111827" shirt="#F6C453" hairStyle="curly" wave />
      <Person x={150} skin="#A9713F" hair="#111827" shirt="#E85D3F" hairStyle="long" front />
      <Person x={386} skin="#8D5524" hair="#111827" shirt="#F8E7C9" hairStyle="short" front />
    </svg>
  );
}

function Person({ x, skin, hair, shirt, hairStyle, beard = false, wave = false, front = false }: { x: number; skin: string; hair: string; shirt: string; hairStyle: "short" | "turban" | "bun" | "cap" | "curly" | "long"; beard?: boolean; wave?: boolean; front?: boolean }) {
  const y = front ? 58 : 34;
  const scale = front ? 1.08 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {wave && <path d="M48 78 Q76 52 72 18" fill="none" stroke={skin} strokeWidth="15" strokeLinecap="round" />}
      {hairStyle === "long" && <path d="M-34 18 Q-42 86 -28 118 L30 118 Q42 80 32 16 Q0 -8 -34 18Z" fill={hair} />}
      <path d="M-52 190 Q-48 118 -18 104 L18 104 Q48 118 52 190Z" fill={shirt} />
      <path d="M-18 104 L0 128 L18 104 L8 100 L0 112 L-8 100Z" fill="rgba(255,255,255,0.55)" />
      <circle cx="0" cy="58" r="34" fill={skin} />
      {hairStyle === "short" && <path d="M-34 54 Q-32 20 0 20 Q32 20 34 54 Q18 34 0 36 Q-20 34 -34 54Z" fill={hair} />}
      {hairStyle === "bun" && (<><circle cx="0" cy="18" r="13" fill={hair} /><path d="M-34 56 Q-30 22 0 22 Q30 22 34 56 Q16 36 0 38 Q-18 36 -34 56Z" fill={hair} /></>)}
      {hairStyle === "turban" && <path d="M-38 52 Q-40 12 0 10 Q40 12 38 52 Q18 38 0 40 Q-20 38 -38 52Z" fill={hair} />}
      {hairStyle === "cap" && <path d="M-36 50 Q-30 18 2 18 Q34 20 36 48 L52 54 Q20 62 -36 50Z" fill={hair} />}
      {hairStyle === "curly" && (<g fill={hair}><circle cx="-28" cy="42" r="15" /><circle cx="-14" cy="28" r="16" /><circle cx="4" cy="24" r="17" /><circle cx="22" cy="30" r="16" /><circle cx="31" cy="46" r="14" /></g>)}
      {hairStyle === "long" && <path d="M-34 58 Q-32 20 0 20 Q32 20 34 58 Q18 34 0 36 Q-20 34 -34 58Z" fill={hair} />}
      {beard && <path d="M-24 72 Q0 104 24 72 Q20 98 0 100 Q-20 98 -24 72Z" fill="#111827" />}
      <circle cx="-11" cy="60" r="3" fill="#1F2937" />
      <circle cx="11" cy="60" r="3" fill="#1F2937" />
      <path d="M-10 76 Q0 84 10 76" fill="none" stroke="#7C3F21" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="-20" cy="71" r="5" fill="rgba(242,135,107,0.45)" />
      <circle cx="20" cy="71" r="5" fill="rgba(242,135,107,0.45)" />
    </g>
  );
}
