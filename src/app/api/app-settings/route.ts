import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/auth";
import { getRuntimeSettings, updateRuntimeSettings } from "@/lib/settings";

const PatchSettingsSchema = z.object({
  defaultLanIp: z.string().trim().min(1).max(120).optional(),
  defaultTailscaleIp: z.string().trim().min(1).max(120).optional(),
  defaultPublicAddr: z.string().trim().max(120).optional(),
  hostRamMb: z.number().int().min(2048).max(524288).optional(),
  hostRamReserveMb: z.number().int().min(512).max(65536).optional(),
  defaultIdleTimeoutMinutes: z.number().int().min(5).max(1440).optional(),
});

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;
  return NextResponse.json({ settings: getRuntimeSettings() });
}

export async function PATCH(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;
  try {
    const body = await req.json();
    const parsed = PatchSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const settings = updateRuntimeSettings(parsed.data);
    return NextResponse.json({ ok: true, settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 500 }
    );
  }
}
