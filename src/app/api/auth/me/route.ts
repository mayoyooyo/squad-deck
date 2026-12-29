import { NextResponse } from "next/server";
import {
  getSessionUser,
  hasAnyUsers,
  isAdminPinConfigured,
  isRequestAdminAuthenticated,
} from "@/lib/auth";

export async function GET(req: Request) {
  const user = getSessionUser(req);
  const hasUsers = hasAnyUsers();
  return NextResponse.json({
    ok: true,
    authenticated: user !== null,
    isAdmin: isRequestAdminAuthenticated(req),
    hasUsers,
    adminPinConfigured: isAdminPinConfigured(),
    user,
  });
}
