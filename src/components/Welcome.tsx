import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { APP } from "@/config/app";
import { NEIGHBORS_IMAGE } from "@/components/neighbors-image";

/**
 * Public landing page, open to everyone: hometown hero, three plain benefits,
 * one call to action. Responsive by design: stacked and thumb-first on phones,
 * wider hero and three-column benefits on desktop.
 */
export function Welcome({ year }: { year?: number }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-ink">
      <section className="relative overflow-hidden bg-[#075B61] text-white">
        <div className="relative mx-auto w-full max-w-3xl px-5 pt-4 sm:px-8 lg:max-w-5xl lg:pt-6">
          <header className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-display text-[19px] font-extrabold tracking-[-0.4px] text-white lg:text-[21px]">
              <LogoMark size={34} left="#F2876B" right="#FFF3E4" />
              nayboro
            </span>
            <Link href="/login" className="inline-flex min-h-12 items-center px-2 text-[15px] font-bold text-white lg:text-base">
              Log in
            </Link>
          </header>

          <div className="pt-7 text-left lg:pt-10">
            <h1 className="font-display text-[40px] font-extrabold leading-[1.08] tracking-[-1.2px] sm:text-5xl lg:text-6xl lg:tracking-[-2px]">
              Meet people from
              <br />
              your hometown.
            </h1>
            <p className="mt-3 text-[16px] font-bold leading-snug text-[#F6C453] sm:text-lg lg:text-xl">
              They may already be your neighbors.
            </p>
          </div>

          <img src={NEIGHBORS_IMAGE} alt="" aria-hidden="true" className="-mx-5 mt-5 block h-auto w-[calc(100%+2.5rem)] max-w-none object-cover object-[center_28%] sm:-mx-8 sm:w-[calc(100%+4rem)] lg:mx-auto lg:h-[360px] lg:w-full lg:max-w-4xl" />
        </div>
      </section>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-6 pt-6 sm:px-8 lg:max-w-5xl lg:pb-8 lg:pt-8">
        <div className="grid gap-4 lg:grid-cols-3 lg:gap-8">
          <Feature tileClassName="bg-[#FDE7E0] text-[#B0472B]" title="Find your people" text="See who lives close by and say hello." icon={<PeopleIcon />} />
          <Feature tileClassName="bg-[#FFF0C9] text-[#8A5A00]" title="Local events" text="Festivals and community events near you." icon={<CalendarIcon />} />
          <Feature tileClassName="bg-[#E0EFEC] text-[#175654]" title="Ask anything" text="Doctors, schools, groceries, anything local." icon={<ChatIcon />} />
        </div>

        <div className="mx-auto mt-6 w-full max-w-xl text-center lg:mt-8">
          <Link href="/login?next=%2Fsetup" className="flex h-14 w-full items-center justify-center rounded-[18px] bg-teal text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(23,86,84,0.22)] transition hover:bg-teal-dark lg:h-16 lg:text-lg">
            Get started
          </Link>
          <p className="mt-4 text-[13px] text-muted lg:text-sm">Free · 18+ · Your exact location is never shared</p>
        </div>

        <footer className="mt-6 text-center text-[12px] leading-6 text-muted sm:text-[13px]">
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
    <div className="flex items-start gap-3.5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tileClassName}`}>{icon}</span>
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
