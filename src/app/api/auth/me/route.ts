import { NextResponse } from "next/server";
import {
  getSessionUser,
  hasAnyUsers,
  hasHost,
  isAdminPinConfigured,
  isRequestAdminAuthenticated,
  isRequestAdminPinAuthenticated,
} from "@/lib/auth";

export async function GET(req: Request) {
  const user = getSessionUser(req);
  return NextResponse.json({
    ok: true,
    authenticated: user !== null,
    isAdmin: isRequestAdminAuthenticated(req),
    isAdminPin: isRequestAdminPinAuthenticated(req),
    isGuest: Boolean(user?.isGuest),
    isPending: Boolean(user?.isPending),
    hasUsers: hasAnyUsers(),
    hasHost: hasHost(),
    adminPinConfigured: isAdminPinConfigured(),
    user,
  });
}
