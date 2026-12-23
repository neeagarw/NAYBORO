import { NEIGHBORS_IMAGE } from "@/components/neighbors-image";

// Serve the embedded hero illustration as a real cached image instead of
// inlining base64 into every landing HTML response.
export function GET() {
  const base64 = NEIGHBORS_IMAGE.replace("data:image/webp;base64,", "");
  const body = Buffer.from(base64, "base64");
  return new Response(body, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(body.length),
    },
  });
}
