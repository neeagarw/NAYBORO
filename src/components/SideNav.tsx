"use client";

// The desktop sidebar (laptops and wider). It lives in the (app) layout, so it stays put while pages load:
// no flash, and every signed-in page has it (profiles, chats, settings, admin…), not just the four tabs.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { Logo } from "@/components/Logo";
import { TabLink } from "@/components/TabLink";
import { Avatar, BellIcon } from "@/components/ui";
import type { Me } from "@/components/BottomNav";

const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const ITEMS: [string, string, React.ReactNode][] = [
  ["/explore", "Explore", <><circle key="a" cx="12" cy="12" r="9" /><path key="b" d="M15.5 8.5l-2 5-5 2 2-5z" /></>],
  ["/people", "People", <><circle key="a" cx="9" cy="8" r="3.5" /><path key="b" d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><circle key="c" cx="17" cy="9" r="2.5" /><path key="d" d="M17.5 14.5c2 .3 3.4 1.9 4 4.5" /></>],
  ["/chats", "Chats", <path key="a" d="M4 5h16v11H9l-5 4z" />],
  ["/activity", "Activity", null],
  ["/you", "You", null],
];
// Pages that belong to a tab without living under its path.
const OWNER: [RegExp, string][] = [[/^\/p\//, "/people"], [/^\/help/, "/you"]];

export function SideNav({ me, badge: badge0, fresh: fresh0, admin = false }: { me: Me | null; badge: number; fresh: boolean; admin?: boolean }) {
  const path = usePathname();
  const [badge, setBadge] = useState(badge0);
  const [fresh, setFresh] = useState(fresh0);
  // The layout doesn't re-render on navigation, so refresh the Chats count and the Activity dot on each page change.
  useEffect(() => {
    let live = true;
    const sb = getClient();
    void Promise.all([sb.rpc("chats_badge"), sb.rpc("has_new_activity")]).then(([b, f]) => {
      if (!live) return;
      if (!b.error) setBadge((b.data as number | null) ?? 0);
      if (!f.error) setFresh(!!f.data && !path.startsWith("/activity"));
    });
    return () => { live = false; };
  }, [path]);
  const owner = OWNER.find(([re]) => re.test(path))?.[1];
  return (
    <aside className="sticky top-6 hidden w-[220px] flex-none flex-col gap-6 self-start pt-2 lg:flex">
      <Link href="/explore" aria-label="Nayboro home" className="px-3"><Logo size={34} /></Link>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {(admin ? [...ITEMS, ["/admin", "Admin", <path key="a" d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />] as [string, string, React.ReactNode]] : ITEMS).map(([href, label, icon]) => {
          const on = path === href || path.startsWith(href + "/") || owner === href;
          return (
            <TabLink key={href} href={href} aria-current={on ? "page" : undefined}
              className={`relative flex h-12 items-center gap-3.5 rounded-2xl px-3 text-[16px] ${on ? "bg-green-tint font-bold text-green" : "font-semibold text-ink hover:bg-surface"}`}>
              {href === "/you" ? (me ? <span aria-hidden="true"><Avatar id={me.id} name={me.name} url={me.photo} size={26} radius={999} /></span> : <Icon><circle cx="12" cy="8.5" r="4" /><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6" /></Icon>)
                : href === "/activity" ? <span aria-hidden="true" className="flex w-[22px] justify-center"><BellIcon /></span>
                : <Icon>{icon}</Icon>}
              {label}
              {href === "/chats" && badge > 0 && <span className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-orange px-[5px] text-[11px] font-extrabold text-ink" aria-label={`${badge} new`}>{badge}</span>}
              {href === "/activity" && fresh && <span className="ml-auto h-2.5 w-2.5 rounded-full bg-orange" aria-label="New" />}
            </TabLink>
          );
        })}
      </nav>
    </aside>
  );
}
