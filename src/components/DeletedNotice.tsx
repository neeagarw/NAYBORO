"use client";

import { useSyncExternalStore } from "react";

// After "Delete my account" (/?deleted=1): a short confirmation on whichever home page shows. Read in the browser so
// the home page itself stays one cached, static page.
const noSubscribe = () => () => {};
export function DeletedNotice() {
  const deleted = useSyncExternalStore(noSubscribe, () => new URLSearchParams(location.search).has("deleted"), () => false);
  if (!deleted) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-3 z-50 mx-auto w-fit max-w-[90vw] rounded-2xl bg-green px-4 py-3 text-sm font-semibold text-white shadow-lg">
      Your account and everything in it has been deleted.
    </div>
  );
}
