import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { serverActivity } from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const actionFilter = (searchParams.get("action") || "").trim().toLowerCase();
  const format = (searchParams.get("format") || "json").toLowerCase();

  let rows = db
    .select()
    .from(serverActivity)
    .orderBy(desc(serverActivity.createdAt))
    .limit(500)
    .all();

  if (actionFilter && actionFilter !== "all") {
    rows = rows.filter((r) => r.action.toLowerCase() === actionFilter);
  }
  if (q) {
    rows = rows.filter(
      (r) =>
        r.serverId.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q) ||
        r.actor.toLowerCase().includes(q) ||
        r.action.toLowerCase().includes(q)
    );
  }

  if (format === "csv") {
    const header = "id,createdAt,serverId,action,actor,detail";
    const lines = rows.map((r) =>
      [r.id, new Date(r.createdAt).toISOString(), r.serverId, r.action, r.actor, r.detail]
        .map(csvCell)
        .join(",")
    );
    return new Response([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="squad-deck-activity.csv"',
      },
    });
  }

  return NextResponse.json({ activity: rows });
}
