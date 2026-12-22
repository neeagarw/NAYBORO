import { ImageResponse } from "next/og";

// Branded social card for /dfwguide, matching the guide cover.
export const alt = "New in DFW: Your First 30 Days, a Nayboro guide";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#fde7e0", padding: "56px 72px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <svg width="64" height="54" viewBox="0 0 120 100">
              <path fill="#f2876b" d="M10 96 Q6 96 6 92 V46 Q6 44 7.5 42.5 L28 21 Q31 18 34 21 L54.5 42.5 Q56 44 56 46 V92 Q56 96 52 96 Z" />
              <path fill="#1f6f6b" d="M68 96 Q64 96 64 92 V38 Q64 36 65.5 34.5 L86 11 Q89 8 92 11 L112.5 34.5 Q114 36 114 38 V92 Q114 96 110 96 Z" />
            </svg>
            <div style={{ fontSize: 40, fontWeight: 800, color: "#17201b" }}>nayboro</div>
          </div>
          <div style={{ fontSize: 24, color: "#56635b" }}>nayboro.com/dfwguide</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 64 }}>
          <div style={{ fontSize: 118, fontWeight: 800, color: "#17201b", lineHeight: 1.02 }}>New in DFW</div>
          <div style={{ fontSize: 72, fontWeight: 800, color: "#1f6f6b", lineHeight: 1.1 }}>Your First 30 Days</div>
          <div style={{ fontSize: 32, color: "#3b463f", marginTop: 28, maxWidth: 900, lineHeight: 1.35 }}>
            A practical guide for desi students and families moving to Dallas-Fort Worth.
          </div>
        </div>
        <div style={{ display: "flex", marginTop: "auto", gap: 16 }}>
          <div style={{ width: 90, height: 64, backgroundColor: "#f2876b", borderRadius: "45px 45px 0 0" }} />
          <div style={{ width: 90, height: 84, backgroundColor: "#1f6f6b", borderRadius: "45px 45px 0 0" }} />
          <div style={{ width: 90, height: 52, backgroundColor: "#f7e7c6", borderRadius: "45px 45px 0 0" }} />
        </div>
      </div>
    ),
    size,
  );
}
