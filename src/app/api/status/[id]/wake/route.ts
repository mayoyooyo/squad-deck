import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers, serverActivity } from "@/db/schema";
import {
  assertSameOrigin,
  isFriendPinConfigured,
  isRequestAdminAuthenticated,
  isRequestFriendWakeAllowed,
} from "@/lib/auth";
import { dispatchServerAction, getAgentHealth } from "@/lib/servers/agent-client";

/**
 * Friend-only wake endpoint: can ONLY start a stopped/sleeping server (never stop/edit/delete).
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;
  const isAdmin = isRequestAdminAuthenticated(req);
  if (!isAdmin && !isRequestFriendWakeAllowed(req)) {
    return NextResponse.json(
      {
        error: isFriendPinConfigured()
          ? "Enter the Friend Wake PIN first."
          : "Friend Wake PIN is not configured (set SQUAD_DECK_FRIEND_PIN).",
        wakeAuthRequired: true,
      },
      { status: isFriendPinConfigured() ? 401 : 503 }
    );
  }

  const { id } = await context.params;
  const server = db
    .select()
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();

  if (!server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  if (server.status === "online" || server.status === "booting") {
    return NextResponse.json({
      ok: true,
      status: server.status,
      detail: `"${server.name}" is already online.`,
    });
  }

  // Enforce Host RAM Guard before waking
  const allServers = db.select().from(hostedServers).all();
  const runningRamMb = allServers
    .filter((s) => s.id !== id && (s.status === "online" || s.status === "booting"))
    .reduce((sum, s) => sum + s.ramLimitMb, 0);
  const health = await getAgentHealth();
  const usableRamMb = Math.max(0, health.hostRamMb - health.hostRamReserveMb);

  if (runningRamMb + server.ramLimitMb > usableRamMb) {
    return NextResponse.json(
      {
        error: `Cannot wake "${server.name}" right now — host RAM is full (${(usableRamMb / 1024).toFixed(1)} GB usable). Ask the host to stop another server first.`,
      },
      { status: 409 }
    );
  }

  const result = await dispatchServerAction(id, "start");
  if (!result.ok) {
    return NextResponse.json({ error: result.detail }, { status: 502 });
  }

  const now = Date.now();
  const nextStatus = result.status ?? "online";
  db.update(hostedServers)
    .set({ status: nextStatus, updatedAt: now })
    .where(eq(hostedServers.id, id))
    .run();

  db.insert(serverActivity)
    .values({
      serverId: id,
      action: "wake",
      actor: isAdmin ? "admin" : "friend",
      detail: result.detail,
      createdAt: now,
    })
    .run();

  return NextResponse.json({
    ok: true,
    status: nextStatus,
    mode: result.mode,
    detail: `Woke "${server.name}"!`,
  });
}
