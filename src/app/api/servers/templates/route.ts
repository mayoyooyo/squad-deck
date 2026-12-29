import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { customTemplates } from "@/db/schema";
import { customTemplateToCatalogEntry, getCatalogById } from "@/lib/servers/catalog";
import { requireAdminAuth } from "@/lib/auth";

const CreateTemplateSchema = z.object({
  name: z.string().trim().min(2).max(60),
  appid: z.number().int().positive().nullable().optional(),
  shortDesc: z.string().trim().max(240).optional().default(""),
  image: z
    .string()
    .trim()
    .min(3)
    .max(160)
    .regex(/^[a-z0-9._:/-]+$/i, "Invalid Docker image reference"),
  defaultPort: z.number().int().min(1024).max(65535),
  protocol: z.enum(["tcp", "udp", "both"]).default("udp"),
  recommendedRamMb: z.number().int().min(512).max(32768).default(4096),
  defaultCpu: z.number().min(0.5).max(16).default(2),
  defaultMaxPlayers: z.number().int().min(2).max(64).default(8),
  versionPresets: z.array(z.string().trim().min(1).max(40)).max(20).optional().default(["latest"]),
  supportsMods: z.boolean().optional().default(false),
  modHint: z.string().trim().max(160).optional().default("Configure mods in Custom Env"),
});

function makeTemplateId(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  if (ascii.length >= 2) return `custom-${ascii}`;
  return `custom-${createHash("sha1").update(name).digest("hex").slice(0, 6)}`;
}

export async function GET() {
  const rows = db.select().from(customTemplates).all();
  return NextResponse.json({
    templates: rows.map(customTemplateToCatalogEntry),
  });
}

export async function POST(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const parsed = CreateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid template", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let id = makeTemplateId(input.name);
    let suffix = 2;
    while (getCatalogById(id) || db.select({ id: customTemplates.id }).from(customTemplates).where(eq(customTemplates.id, id)).get()) {
      id = `${makeTemplateId(input.name)}-${suffix++}`;
    }

    const presets = input.versionPresets.length > 0 ? input.versionPresets : ["latest"];
    const row = {
      id,
      appid: input.appid ?? null,
      name: input.name,
      shortDesc: input.shortDesc || `Custom Docker server (${input.image})`,
      image: input.image,
      defaultPort: input.defaultPort,
      protocol: input.protocol,
      recommendedRamMb: input.recommendedRamMb,
      defaultCpu: input.defaultCpu,
      defaultMaxPlayers: input.defaultMaxPlayers,
      versionPresetsJson: JSON.stringify(presets),
      supportsMods: input.supportsMods ? 1 : 0,
      modHint: input.modHint,
      createdAt: Date.now(),
    };

    db.insert(customTemplates).values(row).run();
    return NextResponse.json(
      { ok: true, template: customTemplateToCatalogEntry(row) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save template" },
      { status: 500 }
    );
  }
}
