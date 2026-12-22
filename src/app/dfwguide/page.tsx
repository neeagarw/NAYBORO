import type { Metadata } from "next";
import Link from "next/link";
import { Logo, LogoMark } from "@/components/Logo";
import { PublicFooter } from "@/components/PublicFooter";
import { APP } from "@/config/app";
import { footerYear } from "@/lib/landing";
import { Checklist, ShareGuide } from "./GuideActions";

// "New in DFW: Your First 30 Days" — the Nayboro team's guide for desi students and
// families moving to Dallas-Fort Worth, as a public page (the PDF is the download).
// Content is transcribed from the guide itself; keep the two in step when it updates.

const TITLE = "New in DFW: Your First 30 Days";
const DESCRIPTION =
  "A practical guide for desi students and families moving to Dallas-Fort Worth: where to live, your first week, trains and tolls, schools, groceries, faith and Sunday classes, parks, making friends, scams to watch for, and a 30-day checklist. From the team at Nayboro.";
const JOIN = "/login?next=%2Fsetup";

export const metadata: Metadata = {
  title: { absolute: `${TITLE} | ${APP.name}` },
  description: DESCRIPTION,
  alternates: { canonical: "https://nayboro.com/dfwguide" },
  openGraph: {
    type: "article",
    siteName: APP.name,
    title: `${TITLE} | ${APP.name}`,
    description: DESCRIPTION,
    url: "https://nayboro.com/dfwguide",
  },
  twitter: { card: "summary_large_image", title: `${TITLE} | ${APP.name}`, description: DESCRIPTION },
};

const TOC: [string, string][] = [
  ["where-to-live", "Where to live"],
  ["first-week", "Your first week"],
  ["getting-around", "Getting around"],
  ["schools", "Schools"],
  ["groceries", "Groceries and food"],
  ["faith", "Faith and Sunday classes"],
  ["parks", "Parks and weekends"],
  ["friends", "How to actually make friends here"],
  ["scams", "Scams to watch for"],
  ["checklist", "Your 30-day checklist"],
];

function Section({ id, n, title, children }: { id: string; n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 pt-14">
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-end justify-center bg-orange pb-2 font-display text-[26px] font-extrabold text-ink [clip-path:polygon(50%_0,100%_38%,100%_100%,0_100%,0_38%)]">
          {n}
        </span>
        <h2 id={`${id}-h`} className="font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.8px] sm:text-[40px]">{title}</h2>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Sub({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-8 font-display text-[22px] font-extrabold leading-tight">{children}</h3>;
}

function P({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`mt-4 text-[17px] leading-relaxed ${className}`}>{children}</p>;
}

/** Guide tables: a real table on wider screens, stacked cards on phones. */
function Rows({ head, rows, label }: { head: [string, string, string]; rows: [string, string, string][]; label: string }) {
  return (
    <>
      <div className="mt-5 flex flex-col gap-3 sm:hidden">
        {rows.map(([a, b, c]) => (
          <div key={a} className="rounded-[20px] border border-teal-line bg-white p-4">
            <p className="text-[17px] font-bold">{a}</p>
            <p className="mt-1 text-[15px] leading-relaxed"><span className="font-semibold text-teal">{head[1]}: </span>{b}</p>
            <p className="mt-1 text-[15px] leading-relaxed"><span className="font-semibold text-teal">{head[2]}: </span>{c}</p>
          </div>
        ))}
      </div>
      <table className="mt-5 hidden w-full border-collapse text-left sm:table" aria-label={label}>
        <thead>
          <tr className="border-b-2 border-teal">
            {head.map((h) => <th key={h} scope="col" className="py-2 pr-4 text-[15px] font-bold text-teal">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(([a, b, c]) => (
            <tr key={a} className="border-b border-line-soft align-top">
              <th scope="row" className="py-3 pr-4 text-[16px] font-bold">{a}</th>
              <td className="py-3 pr-4 text-[16px] leading-relaxed">{b}</td>
              <td className="py-3 text-[16px] leading-relaxed">{c}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function NayboroCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-8 flex gap-4 rounded-[24px] bg-teal p-6 text-white">
      <span className="hidden shrink-0 pt-1 sm:block"><LogoMark size={44} left="#F2876B" right="#FFFFFF" label={null} /></span>
      <div>
        <p className="font-display text-[20px] font-extrabold leading-snug">{title}</p>
        <p className="mt-1.5 text-[16px] leading-relaxed text-on-teal-muted">{children}</p>
        <Link href={JOIN} className="mt-4 inline-flex min-h-12 items-center rounded-[14px] bg-white px-5 text-[16px] font-bold text-teal-dark">
          Join Nayboro free
        </Link>
      </div>
    </div>
  );
}

function Tips({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="mt-4 flex flex-col gap-3">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-[17px] leading-relaxed">
          <span aria-hidden="true" className="mt-[7px] h-3.5 w-3.5 shrink-0 bg-orange [clip-path:polygon(50%_0,100%_45%,100%_100%,0_100%,0_45%)]" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Cover-style skyline and houses, drawn in brand colours (no image asset needed). */
function HeroArt() {
  return (
    <svg role="img" aria-label="Illustration of Dallas-Fort Worth houses and skyline at sunrise" viewBox="0 0 1200 560" className="mt-8 w-full rounded-[24px]">
      <rect width="1200" height="560" fill="#fde7e0" />
      <circle cx="880" cy="215" r="150" fill="#f7b267" />
      <g fill="#ffffff" opacity="0.9"><ellipse cx="180" cy="95" rx="85" ry="30" /><ellipse cx="1010" cy="80" rx="70" ry="25" /></g>
      <g fill="#7fb3a8">
        <rect x="60" y="230" width="80" height="210" /><rect x="300" y="190" width="85" height="250" />
        <rect x="560" y="215" width="80" height="225" /><rect x="1010" y="225" width="85" height="215" />
      </g>
      <g fill="#2e7d74">
        <path d="M215 440 V170 L262 105 L310 170 V440 Z" /><rect x="415" y="120" width="95" height="320" rx="18" />
        <path d="M660 440 V185 L712 140 V440 Z" /><rect x="745" y="165" width="90" height="275" />
      </g>
      <g fill="#cfe6df">
        {Array.from({ length: 5 }).map((_, r) => Array.from({ length: 3 }).map((_, c) => (
          <rect key={`${r}-${c}`} x={432 + c * 26} y={150 + r * 52} width="14" height="18" rx="3" />
        )))}
        {Array.from({ length: 4 }).map((_, r) => Array.from({ length: 3 }).map((_, c) => (
          <rect key={`b${r}-${c}`} x={762 + c * 26} y={195 + r * 52} width="14" height="18" rx="3" />
        )))}
      </g>
      <circle cx="925" cy="205" r="34" fill="#175654" />
      <g fill="#f7b267">{Array.from({ length: 9 }).map((_, i) => <circle key={i} cx={905 + (i % 3) * 20} cy={188 + Math.floor(i / 3) * 18} r="4" />)}</g>
      <path d="M912 440 L922 240 M938 440 L928 240" stroke="#175654" strokeWidth="7" />
      <path d="M0 440 Q300 400 600 432 T1200 425 V560 H0 Z" fill="#1f6f6b" />
      <path d="M0 505 Q400 468 1200 492 V560 H0 Z" fill="#175654" />
      <g stroke="#d5ebe7" strokeWidth="6" strokeLinecap="round" strokeDasharray="46 40"><path d="M20 532 H1180" /></g>
      <g>
        <path d="M105 448 V372 L185 305 L265 372 V448 Z" fill="#ffffff" />
        <path d="M92 376 L185 296 L278 376 L262 390 L185 322 L108 390 Z" fill="#e0654a" />
        <rect x="168" y="398" width="34" height="50" rx="16" fill="#1f6f6b" /><circle cx="185" cy="365" r="13" fill="#f7b267" />
        <path d="M430 448 V378 L505 315 L580 378 V448 Z" fill="#f7dcc0" />
        <path d="M418 382 L505 307 L592 382 L576 396 L505 332 L434 396 Z" fill="#175654" />
        <rect x="488" y="400" width="34" height="48" rx="16" fill="#e0654a" /><circle cx="505" cy="370" r="13" fill="#f7b267" />
        <path d="M700 448 V368 L748 322 L796 368 V448 Z" fill="#f2876b" />
        <path d="M800 448 V352 L862 292 L924 352 V448 Z" fill="#123f3a" />
        <rect x="843" y="396" width="38" height="52" rx="18" fill="#f7b267" />
        <path d="M940 448 V374 L1018 308 L1096 374 V448 Z" fill="#ffffff" />
        <path d="M928 378 L1018 300 L1108 378 L1092 392 L1018 326 L944 392 Z" fill="#f2994a" />
        <rect x="1000" y="400" width="34" height="48" rx="16" fill="#1f6f6b" /><circle cx="1018" cy="368" r="13" fill="#f7b267" />
      </g>
      <g fill="#175654"><circle cx="70" cy="405" r="34" /><circle cx="640" cy="412" r="28" /><circle cx="1145" cy="400" r="36" /></g>
    </svg>
  );
}

export default async function DfwGuidePage() {
  const year = await footerYear();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: TITLE,
    description: DESCRIPTION,
    image: "https://nayboro.com/dfwguide/opengraph-image",
    author: { "@type": "Organization", name: "Nayboro", url: "https://nayboro.com" },
    publisher: { "@type": "Organization", name: "Nayboro", url: "https://nayboro.com" },
    dateModified: "2026-12-21",
    mainEntityOfPage: "https://nayboro.com/dfwguide",
  };
  return (
    <div className="min-h-dvh bg-mist text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header className="sticky top-0 z-40 border-b border-teal-line bg-mist/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-2.5">
          <Link href="/" aria-label="Nayboro home" className="inline-flex min-h-12 items-center"><Logo size={36} /></Link>
          <Link href={JOIN} className="inline-flex min-h-12 items-center rounded-[14px] bg-teal px-5 text-[15px] font-bold text-white">Join free</Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 pb-28 sm:pb-16">
        {/* Hero */}
        <div className="pt-8 sm:pt-12">
          <p className="text-[14px] font-semibold text-muted">From the team at Nayboro · Last updated December 21, 2026</p>
          <h1 className="mt-3 font-display text-[44px] font-extrabold leading-[1.02] tracking-[-1.5px] sm:text-[64px]">
            New in DFW
            <span className="block text-teal">Your First 30 Days</span>
          </h1>
          <p className="mt-4 max-w-xl text-[18px] leading-relaxed text-muted sm:text-[20px]">
            A practical guide for desi students and families moving to Dallas-Fort Worth.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href={JOIN} className="flex h-14 items-center justify-center rounded-[18px] bg-teal px-8 text-[17px] font-bold text-white">
              Join Nayboro free
            </Link>
            <a href="/dfw-guide.pdf" download className="flex h-14 items-center justify-center rounded-[18px] border-2 border-teal bg-white px-8 text-[17px] font-bold text-teal-dark">
              Download PDF
            </a>
          </div>
          <p className="mt-4 text-[14px] text-muted">Free · 18+ · Your exact location is never shared</p>
          <HeroArt />
        </div>

        {/* Intro */}
        <div className="pt-12">
          <h2 className="font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.8px] sm:text-[40px]">Dallas-Fort Worth is not one place.</h2>
          <P>
            You might live in Frisco, work in Irving, take the kids to class in Allen and buy groceries in Plano, all in a
            normal week. Those places look close on a map. They do not feel close at 5:30 pm.
          </P>
          <div className="mt-6 rounded-[24px] bg-orange-tint p-6">
            <p className="font-display text-[22px] font-extrabold leading-snug">So start with one address: your campus, your office or your child&apos;s school.</p>
            <p className="mt-2 text-[17px] leading-relaxed">Choose your home around that. Everything else gets easier.</p>
          </div>
          <NayboroCard title="You are not starting from zero.">
            Someone from your hometown may already live a few miles away. Nayboro helps you find them. Join free and add your hometown.
          </NayboroCard>
        </div>

        {/* Contents */}
        <nav aria-label="Inside this guide" className="pt-12">
          <h2 className="font-display text-[28px] font-extrabold tracking-[-0.5px]">Inside this guide</h2>
          <ol className="mt-4 grid gap-x-8 sm:grid-cols-2">
            {TOC.map(([id, label], i) => (
              <li key={id} className="border-b border-line-soft">
                <a href={`#${id}`} className="flex min-h-12 items-center gap-3 py-2 text-[17px] font-semibold">
                  <span className="font-display font-extrabold text-orange-text">{i + 1}</span> {label}
                </a>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[14px] leading-relaxed text-muted">
            Rules, routes and class times change, so check the official site before you act on anything important. This is
            general information, not professional advice. See the <a href="#disclaimer" className="font-semibold text-teal underline underline-offset-2">full disclaimer</a> at the end.
          </p>
        </nav>

        {/* 1 Where to live */}
        <Section id="where-to-live" n={1} title="Where to live">
          <Rows label="Areas to live in Dallas-Fort Worth" head={["Area", "Good for", "Know before you go"]} rows={[
            ["Richardson", "UTD students, desi food and groceries", "Check the walk to the station or campus, especially in summer"],
            ["Irving, Las Colinas, Valley Ranch", "Offices, apartments, places of worship, airport access", "Living near a train station and living far from one are very different"],
            ["Coppell", "Families who want to be near Irving and the airport", "Compare rent and home prices with Irving first"],
            ["Plano", "Families, desi groceries, trains", "A Plano address is not always in Plano ISD"],
            ["Frisco", "Families, newer homes, places of worship, groceries", "You will drive for almost everything"],
            ["Allen, McKinney, Prosper, Little Elm", "More space, newer neighborhoods", "Dallas and the airport become longer trips"],
            ["Arlington", "UTA students", "A cheaper apartment far from campus can cost you in rides"],
            ["Denton", "UNT students", "The A-train does not run on Sundays"],
            ["Dallas", "SMU students, city life", "Regular trips to Plano, Frisco or Irving add up"],
          ]} />
          <Sub>Before you sign a lease</Sub>
          <Tips items={[
            "Visit in person or ask for a live video tour of the exact unit.",
            "Get every monthly charge in writing: parking, trash, pest control, amenities and utilities.",
            "Ask about the deposit, the fee for leaving early and the guest parking rules. Towing is common.",
            "Ask what a typical summer electricity bill looks like. Texas air conditioning is not cheap.",
          ]} />
          <div className="mt-8 rounded-[24px] bg-orange-tint p-6">
            <p className="font-display text-[20px] font-extrabold">No US credit history yet?</p>
            <p className="mt-1.5 text-[16px] leading-relaxed">
              Ask the leasing office what they accept instead. Common options are a job offer letter, proof of funds, a
              larger deposit or a guarantor. Ask before you pay an application fee.
            </p>
          </div>
          <NayboroCard title="Ask someone who lives there.">
            A listing will not tell you about the noise, the parking or the evening walk from the station. Post the area and
            your budget on Nayboro and ask people nearby.
          </NayboroCard>
        </Section>

        {/* 2 First week */}
        <Section id="first-week" n={2} title="Your first week">
          <ol className="grid gap-4 sm:grid-cols-2">
            {[
              ["Get a phone number.", "Prepaid plans usually need no credit history. You will need a US number for almost everything else."],
              ["Open a bank account.", "Many banks accept a passport and visa documents without a Social Security Number, but it depends on the bank. Call the branch first."],
              ["Sort out health insurance.", "Ask your employer or university on day one, because enrollment windows can be short. If your parents are visiting, look at visitor insurance before they fly."],
              ["Know the SSN rules.", "F-1 students need an eligible job before they can apply for a Social Security Number. Start with your university's international office."],
              ["Keep your documents together.", "Save your passport, visa, I-94, lease and school or work papers in one secure folder."],
              ["Plan for the heat.", "From late spring, keep water in the car and never leave a child or pet inside, even for a minute."],
            ].map(([title, body], i) => (
              <li key={title} className={`rounded-[24px] p-5 ${i % 2 ? "bg-green-tint" : "bg-orange-tint"}`}>
                <p aria-hidden="true" className="font-display text-[28px] font-extrabold text-teal">{i + 1}</p>
                <h3 className="mt-1 text-[18px] font-bold">{title}</h3>
                <p className="mt-1 text-[16px] leading-relaxed">{body}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* 3 Getting around */}
        <Section id="getting-around" n={3} title="Getting around">
          <Sub>Without a car</Sub>
          <P>It is possible if you live near campus or a train station. Choose the station first, then the apartment.</P>
          <Rows label="Trains in Dallas-Fort Worth" head={["Train", "What it connects", "Good to know"]} rows={[
            ["DART Silver Line", "Plano, Richardson, UT Dallas, Addison, Carrollton and DFW Airport Terminal B", "The easiest airport train for UTD students. Runs seven days a week"],
            ["DART Orange Line", "DFW Airport Terminal A, Irving and downtown Dallas", "Useful for Las Colinas and Irving"],
            ["TEXRail", "DFW Airport and downtown Fort Worth", "Check the schedule before a flight"],
            ["DCTA A-train", "Denton and Trinity Mills in Carrollton, where you can switch to DART", "Monday to Saturday only"],
          ]} />
          <P><strong>Students:</strong> ask your university about transit passes before you buy one.</P>
          <Sub>With a car</Sub>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[24px] bg-orange-tint p-6">
              <p className="font-display text-[36px] font-extrabold text-teal">90 days</p>
              <p className="text-[16px] font-semibold">to drive on your foreign licence</p>
            </div>
            <div className="rounded-[24px] bg-green-tint p-6">
              <p className="font-display text-[36px] font-extrabold text-teal">30 days</p>
              <p className="text-[16px] font-semibold">to register a car you bring to Texas</p>
            </div>
          </div>
          <div className="mt-6 grid gap-x-8 sm:grid-cols-2">
            <div>
              <Sub>Driving on your foreign licence</Sub>
              <P>New residents can drive for up to 90 days on a valid licence from a qualifying country. An International Driving Permit does not extend that.</P>
              <Sub>Registering a car you bring to Texas</Sub>
              <P>Do this within 30 days. You will need Texas insurance.</P>
              <Sub>Emissions test</Sub>
              <P>Most petrol cars from 2 to 24 years old need one in Collin, Dallas, Denton, Tarrant, Ellis, Johnson, Kaufman, Parker and Rockwall counties. The yearly safety inspection for regular cars has ended.</P>
            </div>
            <div>
              <Sub>Getting a Texas licence</Sub>
              <P>Plan for a written test and a driving test. Book your Texas DPS appointment early and check the document list for your visa type.</P>
              <Sub>New ID rule</Sub>
              <P>Since March 5, 2026, first-time registration needs specific ID. If you use a foreign passport, it must be unexpired and you need a second document, such as your I-94. Check the TxDMV list before you go.</P>
              <Sub>Tolls</Sub>
              <P>Many major roads here are toll roads. Get a TollTag and add the right number plate. In a rental car, ask how tolls are charged before you leave the counter.</P>
            </div>
          </div>
        </Section>

        {/* 4 Schools */}
        <Section id="schools" n={4} title="Schools: check the address, not the city">
          <P>
            This is the most expensive mistake families make. A city name does not tell you the school district.{" "}
            <strong>A Frisco address can be in Frisco ISD, Prosper ISD or Lewisville ISD, depending on the street.</strong>
          </P>
          <div className="mt-6 rounded-[24px] bg-orange-tint p-6">
            <p className="font-display text-[22px] font-extrabold">Before you pay a deposit</p>
            <ol className="mt-4 grid gap-5 sm:grid-cols-2">
              {[
                <>Look up the exact address with the district&apos;s own tool, such as Frisco ISD &ldquo;Find Your Zone&rdquo; or Plano ISD &ldquo;School Finder.&rdquo;</>,
                <>Check elementary, middle and high school. All three matter.</>,
                <>Contact the district to confirm, especially if the home is near a boundary. Even Frisco ISD says its online search is only a guide.</>,
                <>Save the reply with your lease papers.</>,
              ].map((item, i) => (
                <li key={i} className="flex gap-3 text-[16px] leading-relaxed">
                  <span aria-hidden="true" className="font-display text-[22px] font-extrabold leading-none text-orange-text">{i + 1}</span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-[16px] font-bold">Do not rely on the listing or an agent&apos;s screenshot.</p>
          </div>
          <div className="grid gap-x-8 sm:grid-cols-[2fr_1fr]">
            <div>
              <Sub>Ask the school about</Sub>
              <P>
                the bus, after-school care, homework, course load and the enrollment documents. Most districts want a birth
                certificate, immunization records, a parent&apos;s ID and proof of address.
              </P>
            </div>
            <div>
              <Sub>Have a toddler?</Sub>
              <P>Join daycare or Montessori waitlists as early as you can.</P>
            </div>
          </div>
          <NayboroCard title="Rankings will not tell you how a school feels. Parents will.">
            Ask on Nayboro by school name: &ldquo;How much homework is there?&rdquo; or &ldquo;Did your child settle in easily after moving here?&rdquo;
          </NayboroCard>
        </Section>

        {/* 5 Groceries */}
        <Section id="groceries" n={5} title="Groceries and food that taste like home">
          <P>Most families use two stores: a regular supermarket for milk, bread and fruit, and a desi store for atta, dal, spices and curry leaves.</P>
          <Rows label="Desi grocery stores in Dallas-Fort Worth" head={["Store", "Where", "Try it for"]} rows={[
            ["Patel Brothers", "Plano, McKinney, Irving", "Full Indian grocery run"],
            ["India Bazaar", "Several DFW stores, including Plano and Richardson", "Full Indian grocery run"],
            ["Hareli Fresh Market", "Frisco: Main Street and Coit Road", "Fresh produce"],
            ["Desi Chowrastha", "Frisco area: Rolater Road, FM 423", "Groceries, biryani, Irani chai"],
            ["Desi District", "Plano, Irving, Frisco area", "Street food plus groceries"],
            ["IndoPak Supermarket", "Plano", "Pakistani food, halal meat"],
            ["Green Valley Meat Market", "Richardson", "Halal meat"],
            ["Asian Brothers", "Irving", "Halal meat"],
          ]} />
          <Sub>Small tips that save money and trouble</Sub>
          <Tips items={[
            "Buy small packs first. Ghee, atta and rice taste different from brand to brand.",
            "Ask which day fresh curry leaves and vegetables arrive.",
            <><strong>Halal:</strong> ask if the meat is zabiha and who certifies it, then check the certifier&apos;s current list.</>,
            <><strong>Jain, vegetarian, no onion or garlic:</strong> ask before you order, including about shared fryers.</>,
          ]} />
          <NayboroCard title="Which ghee tastes like home?">
            Which dosa is actually crisp? Whose haleem is worth the drive? Everyone from your hometown has an opinion. Ask them on Nayboro.
          </NayboroCard>
        </Section>

        {/* 6 Faith */}
        <Section id="faith" n={6} title="Faith and Sunday classes">
          <P>
            For many families, weekend class is where their first friendships start. You see the same parents in the same
            parking lot every week. Places are listed in alphabetical order.
          </P>
          <Sub>Churches</Sub>
          <Rows label="Churches" head={["Church", "City", "Good to know"]} rows={[
            ["CSI Church", "Garland", "Services in Malayalam and English"],
            ["Mar Thoma Church of Dallas", "Carrollton", "Services in English and Malayalam"],
            ["St. Mary's Orthodox Church of India", "Carrollton", "Contact the church for service times"],
            ["St. Thomas Syro-Malabar Catholic Church", "Garland", "Contact the church for service times"],
          ]} />
          <Sub>Gurdwaras</Sub>
          <Rows label="Gurdwaras" head={["Gurdwara", "City", "Good to know"]} rows={[
            ["Gurdwara Akaljot", "Garland", "Punjabi and Sikhism classes"],
            ["Gurdwara Nishkam Seva", "Irving", "Contact them for children's classes"],
            ["Gurdwara Singh Sabha", "Richardson", "Contact them for children's classes"],
          ]} />
          <Sub>Jain temple</Sub>
          <Rows label="Jain temple" head={["Temple", "City", "Good to know"]} rows={[
            ["Jain Society of North Texas", "Dallas", "Derasar on Webb Chapel Road, with pathshala for children"],
          ]} />
          <Sub>Mandirs</Sub>
          <Rows label="Mandirs" head={["Mandir", "City", "Good to know"]} rows={[
            ["BAPS Shri Swaminarayan Mandir", "Irving", "Contact the mandir for children's activities"],
            ["DFW Hindu Temple (Ekta Mandir)", "Irving", "Vidya Vikas school, including language classes"],
            ["Karya Siddhi Hanuman Temple", "Frisco", "Bala Datta program, plus language, music and dance classes"],
            ["Radha Krishna Temple", "Allen", "Bal Mukund for ages 5 to 15, plus Hindi, Marathi, Gujarati and Telugu classes"],
          ]} />
          <Sub>Masjids and Islamic centers</Sub>
          <Rows label="Masjids and Islamic centers" head={["Center", "City", "Good to know"]} rows={[
            ["East Plano Islamic Center (EPIC)", "Plano", "Sunday school, kindergarten to grade 12, plus help for newcomers"],
            ["Islamic Association of North Texas", "Richardson", "Sunday school and youth programs"],
            ["Islamic Center of Frisco", "Frisco", "Sunday school and youth activities"],
            ["Islamic Center of Irving", "Irving", "Sunday school and Quran program"],
            ["Valley Ranch Islamic Center", "Irving", "Weekday and weekend Quran school"],
          ]} />
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[24px] bg-orange-tint p-6">
              <p className="font-display text-[20px] font-extrabold">First visit?</p>
              <p className="mt-1.5 text-[16px] leading-relaxed">
                Check the website for timings, dress code, head covering and photo rules.{" "}
                <strong>Volunteering for an hour is an easy way to start talking to people.</strong> Many yearly classes
                start in August or September, so ask about space.
              </p>
            </div>
            <div className="rounded-[24px] bg-green-tint p-6">
              <p className="font-display text-[20px] font-extrabold">Coming up in 2027</p>
              <ul className="mt-1.5 flex flex-col gap-1 text-[16px] leading-relaxed">
                <li><strong>Mid-January:</strong> Lohri, Sankranti, Pongal</li>
                <li><strong>Around February 8:</strong> Ramadan begins</li>
                <li><strong>Around March 9:</strong> Eid al-Fitr</li>
                <li><strong>March:</strong> Holi and Easter</li>
                <li><strong>April:</strong> Mahavir Jayanti, Vaisakhi</li>
              </ul>
              <p className="mt-2 text-[15px]">Ramadan and Eid depend on the moon.</p>
            </div>
          </div>
          <NayboroCard title="Looking for your own tradition or language?">
            A Shia center, a Tamil church, a Gujarati class, or someone to share your first iftar or Pongal lunch with. Ask on Nayboro.
          </NayboroCard>
        </Section>

        {/* 7 Parks */}
        <Section id="parks" n={7} title="Parks and weekends">
          <Rows label="Parks in Dallas-Fort Worth" head={["Park", "City", "Good for"]} rows={[
            ["Frisco Commons", "Frisco", "Playground, picnics and a pond"],
            ["Warren Sports Complex", "Frisco", "Sports and space for kids to run"],
            ["Hoblitzelle Park", "Plano", "Playgrounds and large family groups"],
            ["Arbor Hills Nature Preserve", "Plano", "Morning walks"],
            ["Celebration Park", "Allen", "Playground and summer water play"],
            ["Klyde Warren Park", "Dallas", "A day out in the city"],
          ]} />
          <P>For a big group, reserve a pavilion through the city and check the grill rules first.</P>
          <NayboroCard title="Free this weekend?">
            See what is happening around DFW in the Events section on Nayboro. Then post a simple plan and see who wants to join.
          </NayboroCard>
        </Section>

        {/* 8 Friends */}
        <Section id="friends" n={8} title="How to actually make friends here">
          <p className="font-display text-[22px] font-extrabold leading-snug text-teal">The secret is simple: same place, same time, three weeks in a row.</p>
          <P>
            People become familiar first and friends later. It also helps to be specific. &ldquo;Anyone want to be
            friends?&rdquo; gets sympathy. A real plan gets replies.
          </P>
          <Sub>If you are one of these, try posting this</Sub>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[
              ["A student", "New at UTD from Jaipur. Anyone going for groceries this Saturday?"],
              ["A couple", "In Plano, no kids. Dosa and a walk at Arbor Hills on Saturday?"],
              ["A parent", "Frisco parents, coffee after Sunday class this week?"],
              ["Working from home", "Evening walks in Valley Ranch, around 7 pm. Who is in?"],
            ].map(([who, post]) => (
              <div key={who}>
                <p className="text-[15px] font-bold text-teal">{who}</p>
                <p className="mt-1.5 rounded-[20px] bg-orange-tint p-4 text-[16px] leading-relaxed">&ldquo;{post}&rdquo;</p>
              </div>
            ))}
            <div className="sm:col-span-2">
              <p className="text-[15px] font-bold text-teal">Hosting your parents</p>
              <p className="mt-1.5 rounded-[20px] bg-orange-tint p-4 text-[16px] leading-relaxed">
                &ldquo;My parents are in Irving for two months. Anyone else&apos;s parents enjoy a morning walk?&rdquo;
              </p>
            </div>
          </div>
          <P><strong>Stay safe:</strong> meet in a public place the first time, and tell someone you trust where you are going.</P>
          <NayboroCard title="This is why we built Nayboro.">
            Find people from your hometown who live near you, say hi and make a plan. If only a few people are there from
            your town, be the one who starts it.
          </NayboroCard>
        </Section>

        {/* 9 Scams */}
        <Section id="scams" n={9} title="Scams to watch for">
          <Rows label="Scams to watch for" head={["Scam", "Warning sign", "What to do"]} rows={[
            ["Fake rental", "Very low price, or a deposit before you see it", "Call the number on the property's own website"],
            ["Fake job", "You must pay to get hired, or deposit a check and send part of it back", "Stop all contact"],
            ["Fake government call", "Someone threatens you or demands payment by phone", "Hang up and call the official number yourself"],
            ["Fake immigration help", "A site that is not .gov charges for free forms", "Ask your university office or a licensed immigration attorney"],
            ["Marketplace scam", "Payment in advance for a car, phone or furniture you have not seen", "Meet in public and inspect it first"],
          ]} />
          <div className="mt-8 rounded-[24px] bg-orange p-6 text-ink">
            <p className="font-display text-[22px] font-extrabold leading-snug">
              Never send your passport, bank login or a verification code to someone you met in a group, however helpful they seem.
            </p>
            <p className="mt-2 text-[17px] font-semibold">Never pay a stranger by wire, gift card or crypto.</p>
          </div>
        </Section>

        {/* 10 Checklist */}
        <Section id="checklist" n={10} title="Your 30-day checklist">
          <Checklist />
        </Section>

        {/* Disclaimer */}
        <section id="disclaimer" aria-labelledby="disclaimer-h" className="scroll-mt-24 pt-16">
          <h2 id="disclaimer-h" className="font-display text-[32px] font-extrabold tracking-[-0.8px] sm:text-[40px]">Disclaimer</h2>
          <dl className="mt-6">
            {[
              ["General information only.", "This guide is not legal, immigration, tax, financial, medical or real estate advice. For your own situation, speak to a licensed professional, your employer or your university's international office."],
              ["Details can change.", "We checked key facts in December 2026, but rules, train schedules, school zones, store locations, class times and fees can change without notice, and we may have made mistakes. Please confirm with the official source before you sign, pay, travel or apply."],
              ["No affiliation.", "Nayboro is not affiliated with, sponsored by or endorsed by the stores, places of worship, schools, universities, transit agencies or government offices named here. Names belong to their owners. A mention does not guarantee quality or service."],
              ["Meeting people.", "Nayboro is for adults 18 and over. We do not promise that any member is who they say they are, so use your own judgment, meet in public and never share financial or identity documents. In an emergency, call 911."],
              ["Your decisions are your own.", "To the extent the law allows, Nayboro is not responsible for losses that result from relying on this guide."],
            ].map(([term, body]) => (
              <div key={term} className="grid gap-1 border-t border-line-soft py-5 sm:grid-cols-[1fr_2fr] sm:gap-6">
                <dt className="text-[17px] font-bold">{term}</dt>
                <dd className="text-[16px] leading-relaxed text-muted">{body}</dd>
              </div>
            ))}
          </dl>
          <div className="rounded-[24px] bg-green-tint p-6">
            <h3 className="font-display text-[22px] font-extrabold">Official sites</h3>
            <ul className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
              {["dart.org", "dcta.net", "dps.texas.gov", "txdmv.gov", "ntta.org", "ssa.gov", "friscoisd.org", "pisd.edu"].map((site) => (
                <li key={site}>
                  <a href={`https://${site}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center text-[16px] font-bold text-teal-dark underline underline-offset-4">{site}</a>
                </li>
              ))}
            </ul>
          </div>
          <P>
            <strong>Found something out of date?</strong> Email{" "}
            <a href={`mailto:${APP.contactEmail}`} className="font-bold text-teal underline underline-offset-2">{APP.contactEmail}</a>{" "}
            and we will fix it.
          </P>
        </section>

        {/* Closing */}
        <section aria-labelledby="closing-h" className="mt-16 rounded-[28px] bg-teal-dark p-7 text-white sm:p-10">
          <h2 id="closing-h" className="font-display text-[34px] font-extrabold leading-[1.08] tracking-[-0.8px] sm:text-[44px]">
            Your people are closer than you think
          </h2>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-on-teal-muted">
            Someone from your hometown is probably driving their kids to Sunday class right now, looking for a good dosa,
            or missing home on a quiet evening, just like you.
          </p>
          <ol className="mt-6 flex flex-col gap-3">
            {["Add your hometown and where you live now.", "See who is nearby and say hi.", "Ask your first question today."].map((step, i) => (
              <li key={step} className="flex gap-3 text-[17px] leading-relaxed">
                <span aria-hidden="true" className="font-display text-[20px] font-extrabold leading-none text-orange">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href={JOIN} className="flex h-14 items-center justify-center rounded-[18px] bg-white px-8 text-[17px] font-bold text-teal-dark">
              Join Nayboro free
            </Link>
            <ShareGuide className="border-2 border-white text-white" />
          </div>
          <p className="mt-8 font-display text-[20px] font-extrabold">Welcome to DFW. Come find your people.</p>
          <p className="mt-1.5 text-[16px] leading-relaxed text-on-teal-muted">
            Know someone moving to DFW soon? Send them this guide before they sign a lease.
          </p>
        </section>

        <PublicFooter year={year} />
      </main>

      {/* Sticky join bar on phones */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-teal-line bg-white/95 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        <Link href={JOIN} className="flex h-12 items-center justify-center rounded-[16px] bg-teal text-[16px] font-bold text-white">
          Join Nayboro free
        </Link>
      </div>
    </div>
  );
}
