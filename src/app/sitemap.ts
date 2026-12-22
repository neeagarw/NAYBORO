import type { MetadataRoute } from "next";
import { APP } from "@/config/app";

// The public pages only. Member pages are private and stay out of search.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? APP.publicUrl).replace(/\/$/, "");
  const entry = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({
    url: `${base}${path}`,
    changeFrequency: "monthly",
    priority,
  });
  return [
    entry("/", 1),
    entry("/terms", 0.5),
    entry("/privacy", 0.5),
    entry("/guidelines", 0.5),
    entry("/help", 0.6),
    entry("/dfwguide", 0.9),
  ];
}
