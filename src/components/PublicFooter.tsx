import Link from "next/link";
import { APP } from "@/config/app";

/** Footer for every public page: legal links, help, contact, Instagram. */
export function PublicFooter({ year, compact = false }: { year?: number; compact?: boolean }) {
  const link = "inline-flex min-h-12 items-center underline decoration-1 underline-offset-4 text-teal";
  return (
    <footer className={compact ? "flex flex-col items-center gap-1 pt-2 text-center text-[13px] text-muted" : "flex flex-col gap-2 py-8 text-[15px] text-muted sm:flex-row sm:items-center sm:justify-between md:text-[17px]"}>
      <span>{year ? `© ${year} ` : ""}{APP.name}, Dallas, Texas · 18+ only</span>
      <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <Link href="/terms" className={link}>Terms</Link>
        <Link href="/privacy" className={link}>Privacy policy</Link>
        <Link href="/guidelines" className={link}>Guidelines</Link>
        <Link href="/help" className={link}>Help</Link>
        <Link href="/dfwguide" className={link}>New in DFW guide</Link>
        <a href={`mailto:${APP.contactEmail}`} className={link}>Contact: {APP.contactEmail}</a>
        <a href={APP.instagramUrl} target="_blank" rel="noopener noreferrer" className={link}>Instagram</a>
      </nav>
    </footer>
  );
}
