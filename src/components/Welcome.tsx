import Link from "next/link";
import { Logo } from "@/components/Logo";
import { APP } from "@/config/app";
import { SignupBox } from "@/components/SignupBox";
import { LandingEvent } from "@/components/LandingEvent";
import { WaitlistJoin } from "@/components/ComingSoon";
import type { LandingPreview } from "@/lib/landing";

// The logged-out home page once the site is open (port of design/mockups/welcome.html, grown for the Dec 21 review):
// says who it's for in plain words, joins by email code right in the hero, uses the desktop width, and answers
// "is anyone here, and is it safe?" with real content: a Team question and its answers, the next curated event,
// how it works, the safety rules, a short FAQ, and a waitlist for people outside the launch metro.
// Sent whole on the first paint (src/app/page.tsx caches the launch state); nothing here reads cookies or the clock.

const PROMISES = [
  "Meet people from your hometown who live nearby",
  "Ask local questions and get answers from people who've been there",
  "We email you when someone from your home state joins near you",
];

const STEPS = [
  ["Tell us your city and hometown", "Takes a minute. You choose how much of your hometown shows: city, state, country or none."],
  ["See who's from home, near you", "People from your hometown or state, in your part of town. Say hi; a chat opens only if they say yes."],
  ["Ask anything local", "Schools, doctors, groceries, temples, taxes. Neighbors who've been there answer."],
];

const SAFETY = [
  ["Chat opens only after a yes", "Anyone can say hi once. Nobody can message you unless you accept."],
  ["Your city, never your address", "We show the city you live in. Never your exact location or distance."],
  ["You choose what shows", "Hometown at the level you pick, or hidden. Turn off \u201cShow me on People\u201d any time."],
  ["Block or report in one tap", "On every profile and chat. The Nayboro Team reviews every report. 18+ only."],
];

const FAQ: [string, React.ReactNode][] = [
  ["Who is Nayboro for?", <>Built first for Indian families and professionals in Dallas-Fort Worth, to find people from their hometown nearby. Everyone 18+ is welcome.</>],
  ["Is it free?", <>Yes. No ads in questions, and nothing to buy.</>],
  ["Do I need a password?", <>No. We email you a 6-digit code to join and to log in. You can add Google if you prefer.</>],
  ["Which areas?", <>All of Dallas-Fort Worth: Fort Worth, Arlington, Irving, Dallas, Plano, Frisco, McKinney, Denton and every city in between. Other cities: join the waitlist below.</>],
  ["What do you do with my data?", <>Only what runs Nayboro. We never sell it. The <Link href="/privacy" className="font-semibold text-green underline">Privacy policy</Link> says it in plain words.</>],
  ["Can I leave?", <>Any time: You \u203a Settings \u203a Delete account removes everything right away.</>],
];

function Check() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Pill({ initials, tone, name, route, className }: { initials: string; tone: string; name: string; route: string; className: string }) {
  return (
    <div className={`absolute flex items-center gap-2.5 rounded-full bg-white py-[7px] pl-[7px] pr-4 shadow-[0_10px_22px_rgba(10,40,26,.3)] ${className}`}>
      <span className={`flex h-10 w-10 items-center justify-center rounded-full font-display text-[12px] font-extrabold ${tone}`}>{initials}</span>
      <span>
        <b className="block text-[14px]">{name}</b>
        <small className="text-xs text-muted">{route}</small>
      </span>
    </div>
  );
}

/** The illustration: example matches (not real members). */
function Hero() {
  return (
    <div aria-hidden="true" className="relative h-[250px] w-full flex-none overflow-hidden rounded-[30px] bg-green md:h-[440px] md:rounded-[40px]">
      <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-hero-blob md:h-64 md:w-64" />
      <div className="absolute -bottom-[50px] -left-[30px] h-[140px] w-[140px] rounded-full bg-hero-blob md:h-56 md:w-56" />
      <Pill initials="PS" tone="bg-yellow-tint text-yellow-text" name="Priya" route="From Jaipur · Irving" className="left-4 top-[22px] md:left-10 md:top-12" />
      <span className="absolute right-4 top-[74px] rotate-[4deg] rounded-full bg-orange px-3.5 py-2 text-[12px] font-bold text-ink md:right-12 md:top-28">Both from Rajasthan</span>
      <Pill initials="VB" tone="bg-green-tint text-green" name="Vikram" route="From Bikaner · Fort Worth" className="right-4 top-[118px] md:right-10 md:top-44" />
      <Pill initials="MP" tone="bg-blue-tint text-blue-text" name="Meera" route="From Pune · Frisco" className="left-[30px] top-[176px] md:left-14 md:top-[290px]" />
      <span className="absolute right-[22px] top-[196px] -rotate-[4deg] rounded-full bg-orange px-3.5 py-2 text-[12px] font-bold text-ink md:right-16 md:top-[330px]">Both play tennis</span>
    </div>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-6 border-t border-line-soft py-10 md:py-14">
      <h2 id={`${id}-h`} className="m-0 font-display text-[26px] font-extrabold tracking-[-0.5px] md:text-[32px]">{title}</h2>
      {intro && <p className="mt-2 max-w-[640px] text-[15px] text-muted">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Welcome({ google = false, preview }: { google?: boolean; preview?: LandingPreview }) {
  const q = preview?.question ?? null;
  const ev = preview?.event ?? null;
  return (
    <div className="min-h-dvh bg-mist text-ink">
      <div className="mx-auto max-w-[1180px] px-5 md:px-8">
        <header className="flex items-center justify-between py-4 md:py-6">
          <Logo size={36} />
          <nav aria-label="Home page" className="flex items-center gap-1 md:gap-6">
            <a href="#how" className="hidden min-h-11 items-center text-sm font-semibold text-muted hover:text-ink md:inline-flex">How it works</a>
            <a href="#safety" className="hidden min-h-11 items-center text-sm font-semibold text-muted hover:text-ink md:inline-flex">Safety</a>
            <a href="#faq" className="hidden min-h-11 items-center text-sm font-semibold text-muted hover:text-ink md:inline-flex">FAQ</a>
            <Link href="/login" className="inline-flex min-h-11 items-center px-1 text-sm font-bold text-green">Log in</Link>
          </nav>
        </header>

        <main>
          {/* Hero: who it's for, the promise, and joining, all in the first screen */}
          <div className="grid gap-6 pb-10 md:grid-cols-[1fr_1fr] md:items-center md:gap-12 md:pb-14">
            <div className="order-2 flex flex-col md:order-1">
              <span className="inline-flex self-start rounded-full bg-green-tint px-3 py-1.5 text-[12px] font-bold text-green">Now open in {APP.launchMetro}</span>
              <h1 className="mt-3 font-display text-[34px] font-extrabold leading-none tracking-[-1px] md:text-[52px]">
                Find <em className="not-italic text-green">your people</em> from back home, right here.
              </h1>
              <p className="mt-3 text-[16px] leading-snug md:text-[18px]">
                For Indian families and professionals across {APP.launchMetro}.
              </p>
              <ul className="my-5 flex flex-col gap-3">
                {PROMISES.map((p) => (
                  <li key={p} className="flex items-start gap-3 text-[14px] leading-[1.4] md:text-[15px]">
                    <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-orange"><Check /></span>
                    {p}
                  </li>
                ))}
              </ul>
              <div className="rounded-3xl border border-line-soft bg-surface p-4 md:p-5">
                <SignupBox google={google} />
              </div>
              <span className="mt-3 text-center text-xs text-muted md:text-left">Free · 18+ · Your exact location is never shared</span>
              <span className="mt-1 text-center text-xs text-muted md:text-left">By joining you agree to our <Link href="/terms" className="font-semibold text-green underline">Terms</Link> and <Link href="/privacy" className="font-semibold text-green underline">Privacy policy</Link>.</span>
            </div>
            <div className="order-1 md:order-2"><Hero /></div>
          </div>

          <Section id="how" title="How it works">
            <ol className="m-0 grid list-none gap-3 p-0 md:grid-cols-3 md:gap-5">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex flex-col gap-2 rounded-3xl border border-line-soft bg-surface p-5">
                  <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-green font-display text-[15px] font-extrabold text-white">{i + 1}</span>
                  <b className="text-[16px]">{t}</b>
                  <span className="text-[14px] leading-snug text-muted">{d}</span>
                </li>
              ))}
            </ol>
          </Section>

          {(q || ev) && (
            <Section id="inside" title="What's inside" intro="A real question from Explore, and what's coming up around town.">
              <div className="grid gap-5 md:grid-cols-[3fr_2fr]">
                {q && (
                  <article aria-label="A question from Explore" className="flex flex-col gap-3 rounded-3xl border border-line-soft bg-surface p-5">
                    <span className="text-[12px] font-bold text-green">{q.topic}</span>
                    <b className="text-[17px] leading-snug">{q.body}</b>
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                      {q.answers.slice(0, 3).map((a, i) => (
                        <li key={i} className="rounded-2xl bg-mist px-3.5 py-2.5">
                          <span className="flex items-center gap-1.5 text-[12px] font-bold">{a.name}
                            <span className="rounded-full bg-green-tint px-1.5 py-px text-[10px] font-bold text-green">Nayboro Team</span></span>
                          <p className="m-0 mt-0.5 text-[14px] leading-snug">{a.body}</p>
                        </li>
                      ))}
                    </ul>
                    <span className="text-[12px] text-muted">Starter questions come from the Nayboro Team and are labelled; members add their own.</span>
                  </article>
                )}
                {ev && (
                  <div className="flex flex-col gap-3">
                    <h3 className="m-0 text-[15px] font-bold">Coming up</h3>
                    <LandingEvent event={ev} tz={preview?.timezone ?? "America/Chicago"} />
                    <span className="text-[12px] text-muted">Events are picked by the Nayboro Team and link to the organizer.</span>
                  </div>
                )}
              </div>
            </Section>
          )}

          <Section id="safety" title="Safe by design" intro="Nayboro is for meeting people, so safety comes first.">
            <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 md:gap-5">
              {SAFETY.map(([t, d]) => (
                <li key={t} className="flex gap-3 rounded-3xl border border-line-soft bg-surface p-5">
                  <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-green text-white"><Check /></span>
                  <span className="flex flex-col gap-1"><b className="text-[15px]">{t}</b><span className="text-[14px] leading-snug text-muted">{d}</span></span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[14px] text-muted">Read the <Link href="/guidelines" className="font-semibold text-green underline">Community guidelines</Link>.</p>
          </Section>

          <Section id="faq" title="Questions">
            <div className="flex flex-col gap-2">
              {FAQ.map(([qq, a]) => (
                <details key={qq} className="group rounded-2xl border border-line-soft bg-surface px-5 py-1">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-bold">
                    {qq}<span aria-hidden="true" className="text-green transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="m-0 pb-4 text-[14px] leading-snug text-muted">{a}</p>
                </details>
              ))}
            </div>
          </Section>

          <Section id="elsewhere" title={`Not in ${APP.launchMetro}?`} intro="Tell us your city and we'll email you when Nayboro opens near you.">
            <div className="max-w-[640px] rounded-3xl border border-line-soft bg-surface p-5 md:p-6"><WaitlistJoin /></div>
          </Section>

          <div className="flex flex-col items-center gap-3 border-t border-line-soft py-10 text-center">
            <b className="font-display text-[24px] font-extrabold">Find your people from back home.</b>
            <a href="#join" className="inline-flex h-12 items-center rounded-[18px] bg-green px-6 text-[16px] font-bold text-white">Join free with your email</a>
          </div>
        </main>

        <footer className="flex flex-col gap-3 border-t border-line-soft py-8 text-[14px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>{APP.name} · 18+ only</span>
          <nav aria-label="Footer" className="flex flex-wrap gap-5">
            <Link href="/privacy" className="text-green underline underline-offset-4">Privacy policy</Link>
            <Link href="/terms" className="text-green underline underline-offset-4">Terms</Link>
            <Link href="/guidelines" className="text-green underline underline-offset-4">Guidelines</Link>
            <a href={`mailto:${APP.contactEmail}`} className="text-green underline underline-offset-4">Contact: {APP.contactEmail}</a>
          </nav>
        </footer>
      </div>
    </div>
  );
}
