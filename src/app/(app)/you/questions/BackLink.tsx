"use client";

import { useRouter } from "next/navigation";
import { BackIcon } from "@/components/ui";

export function BackLink({ fallback = "/you" }: { fallback?: string }) {
  const router = useRouter();
  return (
    <button aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push(fallback))}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
  );
}
