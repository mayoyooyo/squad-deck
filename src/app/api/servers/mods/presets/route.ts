import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { modPresets } from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";
import { safeJsonParse } from "@/lib/utils";

const CreatePresetSchema = z.object({
  catalogId: z.string().trim().min(1).max(60),
  name: z.string().trim().min(2).max(60),
  mods: z.array(z.string().trim().min(1).max(120)).max(200),
  joinPackUrl: z.string().trim().max(500).optional().default(""),
});

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { searchParams } = new URL(req.url);
  const catalogId = (searchParams.get("catalogId") || "").trim();
  const rows = catalogId
    ? db
        .select()
        .from(modPresets)
        .where(eq(modPresets.catalogId, catalogId))
        .orderBy(desc(modPresets.createdAt))
        .all()
    : db.select().from(modPresets).orderBy(desc(modPresets.createdAt)).all();

  return NextResponse.json({
    presets: rows.map((r) => ({
      id: r.id,
      catalogId: r.catalogId,
      name: r.name,
      mods: safeJsonParse<string[]>(r.modsJson, []),
      joinPackUrl: r.joinPackUrl,
      createdAt: r.createdAt,
    })),
  });
}

export async function POST(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const body = await req.json().catch(() => null);
  const parsed = CreatePresetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid mod preset payload" }, { status: 400 });
  }
  const id = `preset-${randomUUID().slice(0, 8)}`;
  const now = Date.now();
  db.insert(modPresets)
    .values({
      id,
      catalogId: parsed.data.catalogId,
      name: parsed.data.name,
      modsJson: JSON.stringify(parsed.data.mods),
      joinPackUrl: parsed.data.joinPackUrl,
      createdAt: now,
    })
    .run();
  return NextResponse.json(
    {
      preset: {
        id,
        catalogId: parsed.data.catalogId,
        name: parsed.data.name,
        mods: parsed.data.mods,
        joinPackUrl: parsed.data.joinPackUrl,
        createdAt: now,
      },
    },
    { status: 201 }
  );
}

export async function DELETE(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) return NextResponse.json({ error: "Missing preset id" }, { status: 400 });
  db.delete(modPresets).where(eq(modPresets.id, id)).run();
  return NextResponse.json({ ok: true, deleted: id });
}
