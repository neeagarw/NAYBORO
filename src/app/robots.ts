import type { MetadataRoute } from "next";
import { APP } from "@/config/app";

// The public pages (home, legal, help) belong in search. Member pages stay private.
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? APP.publicUrl).replace(/\/$/, "");
  return {
    rules: [{
      userAgent: "*",
      allow: ["/$", "/terms", "/privacy", "/guidelines", "/help", "/dfwguide"],
      disallow: ["/people", "/p/", "/chats", "/explore", "/admin", "/setup", "/login", "/api/", "/unsubscribed"],
    }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
