import { NextResponse } from "next/server";
import { requireUserAuth } from "@/lib/auth";
import { syncSingleSteamAccount } from "@/lib/steam/openid";

export async function POST(req: Request) {
  const { user, error } = requireUserAuth(req);
  if (error) return error;

  if (!user.steamId) {
    return NextResponse.json(
      { error: "Link your Steam account first before syncing games." },
      { status: 400 }
    );
  }

  const result = await syncSingleSteamAccount(user.steamId, {
    userId: user.id,
    familyId: user.familyId,
    isPrimary: user.familyRole === "head",
  });

  return NextResponse.json({
    ok: result.ok,
    syncedCount: result.syncedCount,
    queuedForEnrichment: result.queuedForEnrichment,
    displayName: result.displayName,
    avatarUrl: result.avatarUrl,
    visibilityState: result.visibilityState,
    warning: result.warning,
  });
}
