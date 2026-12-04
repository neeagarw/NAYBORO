import { cache } from "react";
import Link from "next/link";
import { ScrollHeader } from "@/components/ScrollHeader";
import { Logo } from "@/components/Logo";
import { BellIcon } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { signPhotos } from "@/lib/photos";
import { BottomNav, type Tab } from "@/components/BottomNav";

/** The bell (top right on every tab): opens Activity; a coral dot when something new happened. */
export function Bell({ fresh }: { fresh: boolean }) {
  return (
    <Link href="/activity" aria-label={fresh ? "Activity, new items" : "Activity"}
      className="relative flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line-soft bg-surface text-ink">
      <BellIcon />
      {fresh && <span aria-hidden="true" className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-orange ring-2 ring-surface" />}
    </Link>
  );
}

/** What every tabbed screen's chrome needs: the Chats badge, the bell dot and your initial (You tab). */
// cache(): the layout (sidebar) and the page both ask; one set of queries per request.
export const shellData = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: me }, { data: badge }, { data: fresh }, { data: admin }] = await Promise.all([
    supabase.from("public_profiles").select("display_name, photo_path").eq("id", user!.id).maybeSingle(),
    supabase.rpc("chats_badge"),
    supabase.rpc("has_new_activity"),
    supabase.rpc("is_admin"),
  ]);
  const photos = await signPhotos([me?.photo_path ?? null]);
  return {
    badge: (badge as number | null) ?? 0, fresh: !!fresh, admin: !!admin,
    me: { id: user!.id, name: me?.display_name ?? "You", photo: me?.photo_path ? photos[me.photo_path] ?? null : null },
  };
});

/** Header (logo + bell, then title) + body, scrolling together, + bottom nav with the Chats badge. */
export async function AppShell({ tab, title, sub, head, children, overlay, compact, wide }: {
  tab: Tab; title: string; sub?: React.ReactNode; head?: React.ReactNode; children: React.ReactNode; overlay?: React.ReactNode;
  /** No visible title (Explore): the logo row is enough; the title stays for screen readers. */
  compact?: boolean;
  /** Laptops: a wider frame (Explore, for two columns of events). */
  wide?: boolean;
}) {
  const { badge, fresh, me } = await shellData();

  const header = (
      <div className="flex flex-col gap-2.5 px-5 pb-2 pt-3">
        {/* Laptops have the sidebar (logo, and Activity with its dot): one way in, so this row is phones only. */}
        <div className="flex items-center justify-between gap-3 lg:hidden">
          <Link href="/explore" aria-label="Nayboro home"><Logo size={30} /></Link>
          <Bell fresh={fresh} />
        </div>
        {compact ? <h1 className="sr-only">{title}</h1> : (
          <div className="min-w-0">
            <h1 className="m-0 font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.3px]">{title}</h1>
            {sub && <span className="text-[15px] text-muted">{sub}</span>}
          </div>
        )}
        {head}
      </div>
  );

  return (
    <div className={wide ? "app-frame wide" : "app-frame"}>
      {/* Like Instagram: everything scrolls; the top bar slides back when you scroll up. Only the bottom nav is fixed. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <ScrollHeader>{header}</ScrollHeader>
        {children}
      </div>
      {overlay}
      <BottomNav tab={tab} badge={badge} me={me} />
    </div>
  );
}
