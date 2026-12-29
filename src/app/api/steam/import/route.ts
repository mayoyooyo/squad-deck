import { NextResponse } from "next/server";
import { z } from "zod";
import { parseLibraryImport } from "@/lib/steam/import";
import { getEnrichProgress, upsertLibraryApps } from "@/lib/steam/sync-service";

const ImportSchema = z.object({
  content: z.string().min(2, "Import content is empty"),
  format: z.enum(["auto", "json", "csv"]).default("auto"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ImportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid import payload" },
        { status: 400 }
      );
    }

    const apps = parseLibraryImport(parsed.data.content, parsed.data.format);
    if (apps.length === 0) {
      return NextResponse.json(
        { error: "No valid Steam games found in the provided JSON/CSV." },
        { status: 400 }
      );
    }

    const result = upsertLibraryApps(apps);
    return NextResponse.json({
      ok: true,
      ...result,
      enrichProgress: getEnrichProgress(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse import file";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
