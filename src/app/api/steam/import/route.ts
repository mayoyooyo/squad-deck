import { NextResponse } from "next/server";
import { z } from "zod";
import { requireHostAuth } from "@/lib/auth";
import { parseLibraryImport } from "@/lib/steam/import";
import { getEnrichProgress, upsertLibraryApps } from "@/lib/steam/sync-service";

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

const ImportSchema = z.object({
  content: z.string().min(2, "Import content is empty"),
  format: z.enum(["auto", "json", "csv"]).default("auto"),
});

export async function POST(req: Request) {
  const auth = requireHostAuth(req);
  if (auth.error) return auth.error;

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_IMPORT_BYTES) {
    return NextResponse.json(
      { error: "Import payload exceeds 2 MB limit." },
      { status: 413 }
    );
  }

  try {
    const raw = await req.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "Import payload exceeds 2 MB limit." },
        { status: 413 }
      );
    }
    const body = JSON.parse(raw);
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
