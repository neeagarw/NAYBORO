"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** A tab in the bottom nav or sidebar. Tapping the tab you're already on scrolls its page back to the top. */
export function TabLink({ href, ...rest }: React.ComponentProps<typeof Link> & { href: string }) {
  const path = usePathname();
  return (
    <Link href={href} {...rest} onClick={(e) => {
      if (path !== href) return;
      e.preventDefault();
      // The page scrolls inside its frame (the visible one: Next keeps earlier screens alive, hidden).
      const frames = Array.from(document.querySelectorAll<HTMLElement>(".app-frame .overflow-y-auto"));
      const box = frames.find((el) => el.offsetParent !== null && el.scrollHeight > el.clientHeight);
      (box ?? document.scrollingElement)?.scrollTo({ top: 0, behavior: "smooth" });
    }} />
  );
}
