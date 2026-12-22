import { DFW_GUIDE_PDF_BASE64 } from "./pdf-data";

// The downloadable guide: nayboro.com/dfw-guide.pdf
export function GET() {
  const bytes = Buffer.from(DFW_GUIDE_PDF_BASE64, "base64");
  return new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="New-in-DFW-Your-First-30-Days-Nayboro.pdf"',
      "Cache-Control": "public, max-age=86400",
    },
  });
}
