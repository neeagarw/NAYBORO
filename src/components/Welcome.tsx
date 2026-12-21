import Link from "next/link";
import { Logo } from "@/components/Logo";
import { PublicFooter } from "@/components/PublicFooter";

/**
 * The public landing page: open to everyone, everywhere. Deliberately minimal —
 * logo, one headline, one line, one call to action. No app screenshots, no
 * feature tour, no waitlist. Responsive: full-width with the CTA above the
 * fold on phones; a designed, centered layout with larger type on desktop.
 */
export function Welcome({ year }: { year?: number }) {
  return (
    <div className="flex min-h-dvh flex-col bg-mist text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between py-5 lg:py-7">
          <Logo size={40} />
          <Link href="/login" className="inline-flex min-h-12 items-center px-2 text-[15px] font-bold text-teal lg:text-base">
            Log in
          </Link>
        </header>

        <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden py-10 text-center lg:py-16">
          <span aria-hidden="true" className="pointer-events-none absolute -left-24 top-6 h-56 w-56 rounded-full bg-teal-tint lg:-left-10 lg:h-80 lg:w-80" />
          <span aria-hidden="true" className="pointer-events-none absolute -right-20 bottom-10 h-48 w-48 rounded-full bg-orange-tint lg:right-0 lg:h-72 lg:w-72" />

          <div className="relative flex max-w-3xl flex-col items-center">
            <span className="rounded-full bg-teal px-4 py-1.5 text-[13px] font-bold text-white lg:text-sm">Now open — everyone welcome</span>
            <h1 className="mt-6 font-display text-[42px] font-extrabold leading-[1.05] tracking-[-1.5px] sm:text-6xl lg:mt-8 lg:text-7xl lg:tracking-[-2.5px]">
              Find your people, wherever you are.
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted sm:text-lg lg:mt-6 lg:text-xl">
              Meet people from your hometown who live near you.
            </p>
            <Link
              href="/login?next=%2Fsetup"
              className="mt-8 flex h-14 w-full max-w-sm items-center justify-center rounded-[18px] bg-teal text-[17px] font-bold text-white sm:w-auto sm:px-12 lg:mt-10 lg:h-16 lg:text-lg"
            >
              Get started
            </Link>
            <p className="mt-5 text-[13px] text-muted lg:text-sm">Free · 18+ · Your exact location is never shared</p>
          </div>
        </main>

        <PublicFooter year={year} />
      </div>
    </div>
  );
}
