import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { hostedServers, serverActivity } from "@/db/schema";
import { sendServerCommandToAgent } from "@/lib/servers/agent-client";
import { requireAdminAuth } from "@/lib/auth";

const CommandSchema = z.object({
  command: z.string().trim().min(1, "Command cannot be empty").max(240),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const server = db
    .select({ id: hostedServers.id, name: hostedServers.name, status: hostedServers.status })
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();

  if (!server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CommandSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid command" },
      { status: 400 }
    );
  }

  const result = await sendServerCommandToAgent(id, parsed.data.command);
  if (!result.ok) {
    return NextResponse.json({ error: result.detail }, { status: 502 });
  }

  db.insert(serverActivity)
    .values({
      serverId: id,
      action: "command",
      actor: "web-ui",
      detail: `> ${parsed.data.command}`,
      createdAt: Date.now(),
    })
    .run();

  return NextResponse.json({
    ok: true,
    mode: result.mode,
    output: result.output,
    detail: result.detail,
  });
}
