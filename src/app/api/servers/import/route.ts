import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/auth";
import { POST as createServer } from "@/app/api/servers/route";

const ImportSchema = z.object({
  format: z.literal("squad-deck-server-v1").optional(),
  server: z.object({
    catalogId: z.string().min(1),
    name: z.string().trim().min(2).max(60),
    flavor: z.string().optional(),
    version: z.string().optional(),
    ramLimitMb: z.number().int().min(512).max(32768),
    cpuLimit: z.number().min(0.5).max(16),
    idleTimeoutMinutes: z.number().int().min(5).max(1440).optional(),
    maxPlayers: z.number().int().min(2).max(64).optional(),
    mods: z.array(z.string()).optional(),
    config: z.record(z.string(), z.unknown()).optional(),
  }),
});

export async function POST(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const body = await req.json().catch(() => null);
  const parsed = ImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid server config JSON", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const s = parsed.data.server;
  const cfg = s.config || {};
  const forwardBody = {
    catalogId: s.catalogId,
    name: s.name,
    flavor: s.flavor,
    version: s.version,
    ramLimitMb: s.ramLimitMb,
    cpuLimit: s.cpuLimit,
    idleTimeoutMinutes: s.idleTimeoutMinutes ?? 15,
    maxPlayers: s.maxPlayers ?? 8,
    mods: s.mods ?? [],
    motd: typeof cfg.motd === "string" ? cfg.motd : undefined,
    seed: typeof cfg.seed === "string" ? cfg.seed : undefined,
    whitelist: typeof cfg.whitelist === "string" ? cfg.whitelist : undefined,
    joinPackUrl: typeof cfg.joinPackUrl === "string" ? cfg.joinPackUrl : undefined,
    pvp: cfg.pvp === "false" ? false : cfg.pvp === "true" ? true : undefined,
    autoUpdate: cfg.autoUpdate === "false" ? false : cfg.autoUpdate === "true" ? true : undefined,
    autoBackup: cfg.autoBackup === "false" ? false : cfg.autoBackup === "true" ? true : undefined,
    backupKeep: cfg.backupKeep ? Number(cfg.backupKeep) : undefined,
  };

  const forwardReq = new Request(new URL("/api/servers", req.url).toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      cookie: req.headers.get("cookie") || "",
      host: req.headers.get("host") || "",
      origin: req.headers.get("origin") || "",
    },
    body: JSON.stringify(forwardBody),
  });
  return createServer(forwardReq);
}
