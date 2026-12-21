import Link from "next/link";
import { Logo } from "@/components/Logo";
import { PublicFooter } from "@/components/PublicFooter";
import { APP } from "@/config/app";

/**
 * The private beta site's front page: what Nayboro is in one line, and the tester
 * sign-in. The public site never renders this — its landing is open to everyone
 * (see Welcome). There is no waitlist capture anywhere on the landing pages.
 */
export function ComingSoon({ year, beta }: { year: number; showLogin?: boolean; beta: { notListedEmail: string | null; joinUrl: string } }) {
  return (
    <div className="flex min-h-dvh flex-col bg-mist text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between py-5 lg:py-7">
          <Logo size={40} />
          <a href={APP.instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center px-2 text-[15px] font-bold text-teal lg:text-base">
            Follow on Instagram
          </a>
        </header>

        <main className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-2 lg:gap-14 lg:py-12">
          <section aria-labelledby="hero" className="flex flex-col items-start">
            <span className="rounded-full bg-coral px-4 py-1.5 text-[13px] font-bold text-coral-ink lg:text-sm">Private beta</span>
            <h1 id="hero" className="mt-5 font-display text-[38px] font-extrabold leading-[1.05] tracking-[-1.5px] sm:text-5xl lg:mt-6 lg:text-6xl lg:tracking-[-2px]">
              Find your people, wherever you are.
            </h1>
            <p className="mt-4 max-w-lg text-[16px] leading-relaxed text-muted lg:text-lg">
              Meet people from your hometown who live near you. This is the test version.
            </p>
          </section>

          <div className="rounded-[28px] border border-teal-line bg-white p-6 sm:p-8 lg:rounded-[36px] lg:p-10">
            <BetaPanel {...beta} />
          </div>
        </main>

        <PublicFooter year={year} />
      </div>
    </div>
  );
}

function BetaPanel({ notListedEmail, joinUrl }: { notListedEmail: string | null; joinUrl: string }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="m-0 font-display text-[28px] font-extrabold tracking-[-0.8px] lg:text-[34px]">You&apos;re early.</h2>
        <p className="m-0 text-[15px] leading-relaxed text-muted lg:text-base">This test version is open to invited beta testers. Sign in with Google or with the email you were invited with.</p>
      </div>
      {notListedEmail && (
        <div role="alert" className="rounded-2xl border border-teal-line bg-mist p-4 text-[15px] leading-normal">
          <b>{notListedEmail}</b> isn&apos;t on the beta tester list yet. If you were invited, ask us to add this exact email.
        </div>
      )}
      <Link href="/login" className="flex h-14 items-center justify-center rounded-[16px] bg-teal text-[17px] font-bold text-white">
        {notListedEmail ? "Try another email" : "Beta tester sign in"}
      </Link>
      <hr className="m-0 border-0 border-t border-teal-line" />
      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-[16px] font-bold">Want to help test?</h3>
        <p className="m-0 text-[15px] leading-relaxed text-muted">
          Email <a href={`mailto:${APP.contactEmail}?subject=Nayboro%20beta`} className="font-semibold text-teal underline underline-offset-2">{APP.contactEmail}</a> with
          your city. We&apos;re adding testers in waves.
        </p>
      </div>
      <p className="m-0 text-[15px] text-muted">
        Not testing? <a href={joinUrl} className="font-bold text-teal underline underline-offset-2">Join Nayboro</a> — it&apos;s open to everyone.
      </p>
    </div>
  );
}
