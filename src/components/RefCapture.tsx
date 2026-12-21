"use client";

import { useEffect } from "react";
import { REF_KEY } from "@/config/app";

/** Keeps an invite code from the URL (/?ref=CODE) until setup claims it. Renders nothing. */
export function RefCapture() {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) try { localStorage.setItem(REF_KEY, ref); } catch { /* private mode: the invite simply isn't claimed */ }
  }, []);
  return null;
}
