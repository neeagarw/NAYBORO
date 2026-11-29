import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import questions from "@/data/seed/questions.json";
import events from "@/data/seed/events.json";

// POST /api/admin/seed { kind: "questions" | "events" }
// Imports the team's seed content (src/data/seed, built by scripts/build_seed_content.py) as the signed-in admin.
// The database functions check that the caller is an admin, and skip anything already imported.
export async function POST(req: NextRequest) {
  const { kind } = (await req.json().catch(() => ({}))) as { kind?: string };
  if (kind !== "questions" && kind !== "events") return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = kind === "questions"
    ? await supabase.rpc("admin_seed_questions", { p_rows: questions })
    : await supabase.rpc("admin_seed_events", { p_rows: events });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
