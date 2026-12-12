"use client";

import { useEffect } from "react";

/** Sets the browser tab title. Used on "We couldn't find that": when a page calls notFound(), Next keeps that
 *  page's own title ("Profile · Nayboro"), which reads as if the profile exists. */
export function PageTitle({ title }: { title: string }) {
  useEffect(() => { document.title = title; }, [title]);
  return null;
}
