import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { hostedServers, serverActivity } from "@/db/schema";
import {
  deleteServerOnAgent,
  dispatchServerAction,
  getAgentHealth,
} from "@/lib/servers/agent-client";
import { requireAdminAuth } from "@/lib/auth";
import { invalidateLibraryCache } from "@/lib/cache";

const ActionSchema = z.object({
  action: z.enum(["start", "stop", "restart", "pin", "unpin", "update", "delete"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const server = db
      .select()
      .from(hostedServers)
      .where(eq(hostedServers.id, id))
      .get();

    if (!server) {
      return NextResponse.json({ error: "Server not found" }, { status: 404 });
    }

    const now = Date.now();
    const { action } = parsed.data;

    if (action === "delete") {
      const delRes = await deleteServerOnAgent(id, false);
      if (!delRes.ok) {
        return NextResponse.json({ error: delRes.detail }, { status: 502 });
      }
      db.delete(hostedServers).where(eq(hostedServers.id, id)).run();
      invalidateLibraryCache();
      db.insert(serverActivity)
        .values({
          serverId: id,
          action: "delete",
          actor: "web-ui",
          detail: delRes.detail,
          createdAt: now,
        })
        .run();
      return NextResponse.json({ ok: true, deleted: id, mode: delRes.mode });
    }

    // Host RAM Guard: avoid triggering Debian OOM killer when waking too many servers
    if (action === "start" && server.status !== "online" && server.status !== "booting") {
      const allServers = db.select().from(hostedServers).all();
      const runningOthers = allServers.filter(
        (s) => s.id !== id && (s.status === "online" || s.status === "booting")
      );
      const runningRamMb = runningOthers.reduce((sum, s) => sum + s.ramLimitMb, 0);
      const health = await getAgentHealth();
      const usableRamMb = Math.max(0, health.hostRamMb - health.hostRamReserveMb);

      if (runningRamMb + server.ramLimitMb > usableRamMb) {
        const runningNames = runningOthers.map((s) => s.name).join(", ");
        return NextResponse.json(
          {
            error: `Host RAM Guard: starting "${server.name}" (${(server.ramLimitMb / 1024).toFixed(1)} GB) would exceed usable host RAM (${(usableRamMb / 1024).toFixed(1)} GB of ${(health.hostRamMb / 1024).toFixed(1)} GB total). Stop another server first${runningNames ? `: ${runningNames}` : ""}.`,
            code: "INSUFFICIENT_HOST_RAM",
          },
          { status: 409 }
        );
      }
    }

    const result = await dispatchServerAction(id, action);
    if (!result.ok) {
      return NextResponse.json({ error: result.detail }, { status: 502 });
    }

    const updates: Partial<typeof hostedServers.$inferInsert> = {
      updatedAt: now,
    };

    if (result.status) {
      updates.status = result.status;
      if (result.status === "stopped" || result.status === "sleeping") {
        updates.playerCount = 0;
      }
    }
    if (action === "pin") updates.pinAwake = 1;
    if (action === "unpin") updates.pinAwake = 0;

    db.update(hostedServers)
      .set(updates)
      .where(eq(hostedServers.id, id))
      .run();
    invalidateLibraryCache();

    db.insert(serverActivity)
      .values({
        serverId: id,
        action,
        actor: "web-ui",
        detail: result.detail,
        createdAt: now,
      })
      .run();

    return NextResponse.json({
      ok: true,
      mode: result.mode,
      status: updates.status ?? server.status,
      pinAwake:
        updates.pinAwake !== undefined
          ? Boolean(updates.pinAwake)
          : Boolean(server.pinAwake),
      detail: result.detail,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to run server action" },
      { status: 500 }
    );
  }
}
